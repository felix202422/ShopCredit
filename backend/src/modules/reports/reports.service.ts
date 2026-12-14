import { Request } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { HttpError } from "../../middleware/errorHandler";
import { money } from "../../lib/validation";
import { ReportQuery } from "./reports.schemas";

const DAY_MS = 86_400_000;

type ReportScope = {
  role: "ADMIN" | "SHOP" | "ATTENDANT" | "CUSTOMER";
  shopId?: string;
  customerId?: string;
};

function toCents(value: Prisma.Decimal | number | null | undefined): number {
  return value == null ? 0 : Math.round(Number(value) * 100);
}

function moneyCents(value: number): string {
  return money(value / 100);
}

function monthRows(count: number) {
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() - count + 1, 1);
  return Array.from({ length: count }, (_, index) => {
    const start = new Date(first.getFullYear(), first.getMonth() + index, 1);
    return {
      start,
      end: new Date(start.getFullYear(), start.getMonth() + 1, 1),
      label: start.toLocaleString("en-US", { month: "short" }),
      year: start.getFullYear()
    };
  });
}

async function resolveScope(req: Request): Promise<ReportScope> {
  const role = req.auth!.user.role;
  if (role === "ADMIN") return { role };
  if (role === "SHOP" || role === "ATTENDANT") {
    if (!req.shopId) throw new HttpError(403, "You are not linked to an active shop.");
    return { role, shopId: req.shopId };
  }

  const customer = await prisma.customer.findUnique({
    where: { userId: req.auth!.user.id },
    select: { id: true }
  });
  if (!customer) throw new HttpError(404, "Customer profile not found.");
  return { role, customerId: customer.id };
}

function accountWhere(scope: ReportScope): Prisma.CreditAccountWhereInput {
  if (scope.shopId) return { shopId: scope.shopId };
  if (scope.customerId) return { customerId: scope.customerId };
  return {};
}

function paymentWhere(scope: ReportScope): Prisma.PaymentWhereInput {
  if (scope.shopId) return { shopId: scope.shopId };
  if (scope.customerId) return { customerId: scope.customerId };
  return {};
}

function applicationWhere(scope: ReportScope): Prisma.CreditApplicationWhereInput {
  if (scope.shopId) return { shopId: scope.shopId };
  if (scope.customerId) return { customerId: scope.customerId };
  return {};
}

async function summary(scope: ReportScope) {
  if (scope.role === "CUSTOMER") {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const [accounts, applications, payments] = await Promise.all([
      prisma.creditAccount.findMany({
        where: accountWhere(scope),
        select: { principal: true, balance: true, status: true, nextDueDate: true }
      }),
      prisma.creditApplication.groupBy({
        by: ["status"],
        where: applicationWhere(scope),
        _count: { _all: true }
      }),
      prisma.payment.aggregate({
        where: paymentWhere(scope),
        _sum: { amount: true },
        _count: { _all: true }
      })
    ]);
    const outstanding = accounts.filter((a) => Number(a.balance) > 0);
    const overdue = accounts.filter((a) => {
      return Number(a.balance) > 0 && a.nextDueDate !== null && a.nextDueDate < today;
    });
    const appCounts = Object.fromEntries(applications.map((a) => [a.status, a._count._all]));
    return {
      totalBorrowed: moneyCents(accounts.reduce((sum, a) => sum + toCents(a.principal), 0)),
      outstanding: moneyCents(outstanding.reduce((sum, a) => sum + toCents(a.balance), 0)),
      repaid: money(payments._sum.amount),
      payments: payments._count._all,
      overdueAccounts: overdue.length,
      activeAccounts: outstanding.length,
      pendingApplications: appCounts.PENDING ?? 0
    };
  }

  const accountsFilter = accountWhere(scope);
  const paymentsFilter = paymentWhere(scope);
  const applicationsFilter = applicationWhere(scope);
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [
    accounts,
    openAccounts,
    overdueAccounts,
    exposure,
    payments,
    thisMonth,
    applications,
    customers,
    shops,
    users
  ] = await Promise.all([
    prisma.creditAccount.aggregate({
      where: accountsFilter,
      _sum: { principal: true, totalPayable: true, balance: true },
      _count: { _all: true }
    }),
    prisma.creditAccount.count({ where: { ...accountsFilter, balance: { gt: 0 } } }),
    prisma.creditAccount.findMany({
      where: { ...accountsFilter, balance: { gt: 0 }, nextDueDate: { lt: today } },
      select: { balance: true }
    }),
    prisma.creditAccount.groupBy({
      by: ["type"],
      where: { ...accountsFilter, balance: { gt: 0 } },
      _sum: { balance: true }
    }),
    prisma.payment.aggregate({ where: paymentsFilter, _sum: { amount: true }, _count: { _all: true } }),
    prisma.payment.aggregate({
      where: { ...paymentsFilter, paidAt: { gte: monthStart } },
      _sum: { amount: true }
    }),
    prisma.creditApplication.groupBy({
      by: ["status"],
      where: applicationsFilter,
      _count: { _all: true }
    }),
    scope.shopId
      ? prisma.customer.count({ where: { shopId: scope.shopId } })
      : scope.role === "ADMIN"
        ? prisma.customer.count()
        : Promise.resolve(0),
    scope.role === "ADMIN"
      ? prisma.shop.groupBy({ by: ["status"], _count: { _all: true } })
      : Promise.resolve([]),
    scope.role === "ADMIN" ? prisma.user.count() : Promise.resolve(0)
  ]);

  const appCounts = Object.fromEntries(applications.map((a) => [a.status, a._count._all]));
  const exposureByType = Object.fromEntries(
    exposure.map((row) => [row.type, money(row._sum.balance)])
  );
  const principalCents = toCents(accounts._sum.principal);
  const dueCents = toCents(accounts._sum.totalPayable);
  const collectedCents = toCents(payments._sum.amount);
  const base = {
    accounts: accounts._count._all,
    openAccounts,
    pendingApplications: appCounts.PENDING ?? 0,
    approvedApplications: appCounts.APPROVED ?? 0,
    overdueAccounts: overdueAccounts.length,
    overdueBalance: moneyCents(overdueAccounts.reduce((sum, row) => sum + toCents(row.balance), 0)),
    outstanding: money(accounts._sum.balance),
    collectedMonth: money(thisMonth._sum.amount),
    collectedTotal: money(payments._sum.amount),
    paymentCount: payments._count._all,
    totalIssued: money(accounts._sum.principal),
    collectionRate: dueCents > 0 ? Math.round((collectedCents / dueCents) * 100) : 0,
    goodsExposure: exposureByType.GOODS ?? "0.00",
    cashExposure: exposureByType.CASH ?? "0.00",
    averageAccountSize: accounts._count._all ? moneyCents(Math.round(principalCents / accounts._count._all)) : "0.00",
    customers
  };
  if (scope.role !== "ADMIN") return base;

  const shopCounts = Object.fromEntries(shops.map((row) => [row.status, row._count._all]));
  return {
    ...base,
    shops: shops.reduce((sum, row) => sum + row._count._all, 0),
    activeShops: shopCounts.ACTIVE ?? 0,
    pendingShops: shopCounts.PENDING ?? 0,
    suspendedShops: shopCounts.SUSPENDED ?? 0,
    users
  };
}

async function monthly(scope: ReportScope, query: ReportQuery) {
  const months = monthRows(query.months);
  const from = months[0].start;
  const [accounts, payments, applications] = await Promise.all([
    scope.role === "CUSTOMER"
      ? Promise.resolve([])
      : prisma.creditAccount.findMany({
          where: { ...accountWhere(scope), startDate: { gte: from } },
          select: { startDate: true, principal: true }
        }),
    prisma.payment.findMany({
      where: { ...paymentWhere(scope), paidAt: { gte: from } },
      select: { paidAt: true, amount: true }
    }),
    scope.role === "CUSTOMER"
      ? Promise.resolve([])
      : prisma.creditApplication.findMany({
          where: { ...applicationWhere(scope), createdAt: { gte: from } },
          select: { createdAt: true }
        })
  ]);

  return months.map((month) => {
    const issued = accounts.filter((account) => account.startDate >= month.start && account.startDate < month.end);
    const collected = payments.filter((payment) => payment.paidAt >= month.start && payment.paidAt < month.end);
    const submitted = applications.filter((application) => application.createdAt >= month.start && application.createdAt < month.end);
    return scope.role === "CUSTOMER"
      ? {
          label: month.label,
          year: month.year,
          total: moneyCents(collected.reduce((sum, payment) => sum + toCents(payment.amount), 0)),
          payments: collected.length
        }
      : {
          label: month.label,
          year: month.year,
          issued: moneyCents(issued.reduce((sum, account) => sum + toCents(account.principal), 0)),
          collected: moneyCents(collected.reduce((sum, payment) => sum + toCents(payment.amount), 0)),
          applications: submitted.length,
          payments: collected.length
        };
  });
}

async function aging(scope: ReportScope) {
  const rows = await prisma.creditAccount.findMany({
    where: { ...accountWhere(scope), balance: { gt: 0 } },
    select: { balance: true, nextDueDate: true }
  });
  const adminBuckets = scope.role === "ADMIN";
  const buckets = adminBuckets
    ? [
        { label: "Current", max: 0 },
        { label: "1–30 days", max: 30 },
        { label: "31–60 days", max: 60 },
        { label: "60+ days", max: Infinity }
      ]
    : [
        { label: "Current", max: 0 },
        { label: "1–30 days", max: 30 },
        { label: "31–60 days", max: 60 },
        { label: "61–90 days", max: 90 },
        { label: "90+ days", max: Infinity }
      ];
  const values = buckets.map(() => 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (const row of rows) {
    const daysLate = row.nextDueDate
      ? Math.max(0, Math.floor((today.getTime() - new Date(row.nextDueDate).setHours(0, 0, 0, 0)) / DAY_MS))
      : 0;
    const index = buckets.findIndex((bucket) => daysLate <= bucket.max);
    values[index < 0 ? values.length - 1 : index] += toCents(row.balance);
  }

  return buckets.map((bucket, index) => ({
    label: bucket.label,
    value: moneyCents(values[index])
  }));
}

export async function dashboard(req: Request, query: ReportQuery) {
  const scope = await resolveScope(req);
  const [stats, trend, agingData] = await Promise.all([
    summary(scope),
    monthly(scope, query),
    scope.role === "CUSTOMER" ? Promise.resolve([]) : aging(scope)
  ]);
  return {
    role: scope.role,
    shopId: scope.shopId ?? null,
    customerId: scope.customerId ?? null,
    stats,
    monthly: trend,
    aging: agingData
  };
}

export async function monthlyReport(req: Request, query: ReportQuery) {
  const scope = await resolveScope(req);
  return { items: await monthly(scope, query), months: query.months };
}

export async function agingReport(req: Request) {
  const scope = await resolveScope(req);
  if (scope.role === "CUSTOMER") throw new HttpError(403, "Portfolio aging is not available to customers.");
  return { items: await aging(scope) };
}

export async function shopPerformance(req: Request) {
  if (req.auth!.user.role !== "ADMIN") throw new HttpError(403, "You do not have permission to view platform reports.");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [shops, accounts, overdue, payments, thisMonth, applications] = await Promise.all([
    prisma.shop.findMany({ select: { id: true, name: true, category: true, status: true }, orderBy: { name: "asc" } }),
    prisma.creditAccount.groupBy({
      by: ["shopId"],
      _sum: { principal: true, balance: true },
      _count: { _all: true }
    }),
    prisma.creditAccount.groupBy({
      by: ["shopId"],
      where: { balance: { gt: 0 }, nextDueDate: { lt: today } },
      _sum: { balance: true }
    }),
    prisma.payment.groupBy({ by: ["shopId"], _sum: { amount: true } }),
    prisma.payment.groupBy({
      by: ["shopId"],
      where: { paidAt: { gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1) } },
      _sum: { amount: true }
    }),
    prisma.creditApplication.groupBy({ by: ["shopId", "status"], _count: { _all: true } })
  ]);

  const accountByShop = new Map(accounts.map((row) => [row.shopId, row]));
  const overdueByShop = new Map(overdue.map((row) => [row.shopId, row]));
  const paymentsByShop = new Map(payments.map((row) => [row.shopId, row]));
  const monthByShop = new Map(thisMonth.map((row) => [row.shopId, row]));
  const appsByShop = new Map<string, Record<string, number>>();
  for (const row of applications) {
    const counts = appsByShop.get(row.shopId) ?? {};
    counts[row.status] = row._count._all;
    appsByShop.set(row.shopId, counts);
  }

  const items = shops.map((shop) => {
    const account = accountByShop.get(shop.id);
    const late = overdueByShop.get(shop.id);
    const paid = paymentsByShop.get(shop.id);
    const month = monthByShop.get(shop.id);
    const appCounts = appsByShop.get(shop.id) ?? {};
    return {
      shopId: shop.id,
      shopName: shop.name,
      category: shop.category,
      status: shop.status,
      accounts: account?._count._all ?? 0,
      outstanding: money(account?._sum.balance),
      overdueBalance: money(late?._sum.balance),
      issued: money(account?._sum.principal),
      collectedTotal: money(paid?._sum.amount),
      collectedMonth: money(month?._sum.amount),
      pendingApplications: appCounts.PENDING ?? 0,
      approvedApplications: appCounts.APPROVED ?? 0
    };
  });

  const categories = new Map<string, {
    category: string;
    shops: number;
    accounts: number;
    outstandingCents: number;
    collectedCents: number;
  }>();
  for (const item of items) {
    const row = categories.get(item.category) ?? {
      category: item.category,
      shops: 0,
      accounts: 0,
      outstandingCents: 0,
      collectedCents: 0
    };
    row.shops += 1;
    row.accounts += item.accounts;
    row.outstandingCents += toCents(Number(item.outstanding));
    row.collectedCents += toCents(Number(item.collectedTotal));
    categories.set(item.category, row);
  }

  return {
    items: items.sort((a, b) => Number(b.outstanding) - Number(a.outstanding)),
    categories: [...categories.values()].map((row) => ({
      category: row.category,
      shops: row.shops,
      accounts: row.accounts,
      outstanding: moneyCents(row.outstandingCents),
      collected: moneyCents(row.collectedCents)
    }))
  };
}
