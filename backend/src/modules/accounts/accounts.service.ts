import { Request } from "express";
import { Prisma, AccountStatus, PaymentMethod } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { HttpError } from "../../middleware/errorHandler";
import { audit } from "../../lib/audit";
import { money } from "../../lib/validation";
import { assertMember } from "../shops/shops.service";
import { appShape, appInclude, loadScoped } from "../applications/applications.service";
import {
  AccountListQuery,
  IssueInput,
  PaymentListQuery,
  RecordPaymentInput
} from "./accounts.schemas";

const ACC_REF_BASE = 3041; // mirrors the frontend's first seeded account
const PAY_REF_BASE = 6001; // mirrors the frontend's first seeded payment
const RCT_REF_BASE = 7001; // mirrors the frontend's first seeded receipt

type Db = Prisma.TransactionClient | typeof prisma;

/* ------------------------------------------------------------- money in cents */

/** DECIMAL/number/string -> integer cents. Never accumulate money as a float. */
function toCents(value: Prisma.Decimal | number | string | null | undefined): number {
  if (value === null || value === undefined) return 0;
  return Math.round(Number(value) * 100);
}

function fromCents(cents: number): string {
  return (cents / 100).toFixed(2);
}

/* ------------------------------------------------------------------ dates */

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function addMonths(d: Date, months: number): Date {
  const x = new Date(d);
  x.setMonth(x.getMonth() + months);
  return x;
}

/* ------------------------------------------------------------- serializing */

const paymentInclude = {
  account: { select: { ref: true } },
  customer: { select: { name: true } },
  shop: { select: { name: true } },
  recordedBy: { select: { name: true } },
  allocations: true,
  receipt: { select: { id: true, ref: true } }
} satisfies Prisma.PaymentInclude;

type PaymentWithRelations = Prisma.PaymentGetPayload<{ include: typeof paymentInclude }>;

const listInclude = {
  customer: { select: { id: true, name: true, phone: true, userId: true } },
  shop: { select: { id: true, name: true } },
  issuedBy: { select: { id: true, name: true } },
  application: { select: { id: true, ref: true, purpose: true } },
  items: { orderBy: { id: "asc" as const } }
} satisfies Prisma.CreditAccountInclude;

const detailInclude = {
  ...listInclude,
  schedule: { orderBy: { installment: "asc" as const } },
  payments: { orderBy: { paidAt: "desc" as const }, include: paymentInclude }
} satisfies Prisma.CreditAccountInclude;

type AccountList = Prisma.CreditAccountGetPayload<{ include: typeof listInclude }>;
type AccountDetail = Prisma.CreditAccountGetPayload<{ include: typeof detailInclude }>;

function accountShape(a: AccountList) {
  return {
    id: a.id,
    ref: a.ref,
    applicationId: a.applicationId,
    applicationRef: a.application?.ref ?? null,
    shopId: a.shopId,
    customerId: a.customerId,
    type: a.type,
    principal: money(a.principal),
    interestRate: money(a.interestRate),
    termMonths: a.termMonths,
    totalPayable: money(a.totalPayable),
    amountPaid: money(a.amountPaid),
    balance: money(a.balance),
    startDate: a.startDate,
    dueDate: a.dueDate,
    nextDueDate: a.nextDueDate,
    status: a.status,
    purpose: a.application?.purpose ?? null,
    notes: a.notes,
    customer: a.customer ? { id: a.customer.id, name: a.customer.name, phone: a.customer.phone } : null,
    customerName: a.customer?.name ?? null,
    shopName: a.shop?.name ?? null,
    issuedByName: a.issuedBy?.name ?? null,
    items: a.items.map((i) => ({
      id: i.id,
      name: i.name,
      qty: i.quantity,
      unitPrice: money(i.unitPrice)
    })),
    createdAt: a.createdAt,
    updatedAt: a.updatedAt
  };
}

function scheduleShape(s: {
  id: string;
  installment: number;
  dueDate: Date;
  amountDue: Prisma.Decimal;
  amountPaid: Prisma.Decimal;
  status: string;
  paidAt: Date | null;
}) {
  return {
    id: s.id,
    installment: s.installment,
    dueDate: s.dueDate,
    amountDue: money(s.amountDue),
    amountPaid: money(s.amountPaid),
    status: s.status,
    paidAt: s.paidAt
  };
}

function paymentShape(p: PaymentWithRelations) {
  const allocation = p.allocations[0];
  return {
    id: p.id,
    ref: p.ref,
    accountId: p.accountId,
    accountRef: p.account?.ref ?? null,
    customerId: p.customerId,
    customerName: p.customer?.name ?? null,
    shopId: p.shopId,
    shopName: p.shop?.name ?? null,
    amount: money(p.amount),
    principalPortion: money(allocation?.principalPortion ?? 0),
    interestPortion: money(allocation?.interestPortion ?? 0),
    method: p.method,
    date: p.paidAt,
    recordedById: p.recordedById,
    recordedByName: p.recordedBy?.name ?? null,
    note: p.note,
    receiptId: p.receipt?.id ?? null,
    receiptRef: p.receipt?.ref ?? null,
    createdAt: p.createdAt
  };
}

/* --------------------------------------------------------------- ref codes */

async function nextRef(
  db: Db,
  table: "creditAccount" | "payment" | "receipt",
  prefix: string,
  base: number
) {
  const rows =
    table === "creditAccount"
      ? await db.creditAccount.findMany({ where: { ref: { startsWith: prefix } }, select: { ref: true } })
      : table === "payment"
        ? await db.payment.findMany({ where: { ref: { startsWith: prefix } }, select: { ref: true } })
        : await db.receipt.findMany({ where: { ref: { startsWith: prefix } }, select: { ref: true } });
  let max = base - 1;
  for (const r of rows) {
    const n = Number(r.ref.slice(prefix.length));
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `${prefix}${max + 1}`;
}

/* ------------------------------------------------------- status reconciliation */

/**
 * Brings stored statuses in line with reality (the frontend's SC.data.reconcile):
 * settled accounts become PAID, accounts whose next installment has passed
 * become OVERDUE. Only time-driven flips happen here - payment writes compute
 * the exact status themselves. Idempotent; returns how many rows changed.
 */
async function reconcile(scope: Prisma.CreditAccountWhereInput): Promise<number> {
  const settled = await prisma.creditAccount.updateMany({
    where: { AND: [scope], balance: { lte: 0 }, status: { notIn: ["PAID", "CANCELLED"] } },
    data: { status: "PAID", nextDueDate: null }
  });
  const overdue = await prisma.creditAccount.updateMany({
    where: {
      AND: [scope],
      balance: { gt: 0 },
      nextDueDate: { lt: startOfToday() },
      status: { notIn: ["OVERDUE", "CANCELLED"] }
    },
    data: { status: "OVERDUE" }
  });
  return settled.count + overdue.count;
}

/* ------------------------------------------------------------------ scoping */

function accountScope(req: Request, queryShopId?: string): Prisma.CreditAccountWhereInput {
  const role = req.auth!.user.role;
  if (role === "ADMIN") return queryShopId ? { shopId: queryShopId } : {};
  if (role === "CUSTOMER") return { customer: { userId: req.auth!.user.id } };
  if (!req.shopId) throw new HttpError(403, "You are not linked to an active shop.");
  if (queryShopId && queryShopId !== req.shopId) {
    throw new HttpError(403, "You do not have access to that shop.");
  }
  return { shopId: req.shopId };
}

function paymentScope(req: Request, queryShopId?: string): Prisma.PaymentWhereInput {
  const role = req.auth!.user.role;
  if (role === "ADMIN") return queryShopId ? { shopId: queryShopId } : {};
  if (role === "CUSTOMER") return { customer: { userId: req.auth!.user.id } };
  if (!req.shopId) throw new HttpError(403, "You are not linked to an active shop.");
  if (queryShopId && queryShopId !== req.shopId) {
    throw new HttpError(403, "You do not have access to that shop.");
  }
  return { shopId: req.shopId };
}

/**
 * Loads an account and proves the caller may act on it:
 * ADMIN -> platform scope; CUSTOMER -> only their own account;
 * SHOP/ATTENDANT -> membership of that account's shop (fail closed).
 */
export async function loadScopedAccount(id: string, req: Request): Promise<AccountDetail> {
  if (!req.auth) throw new HttpError(401, "Sign in to continue.");
  const account = await prisma.creditAccount.findUnique({ where: { id }, include: detailInclude });
  if (!account) throw new HttpError(404, "Credit account not found.");

  const role = req.auth.user.role;
  if (role === "ADMIN") return account;
  if (role === "CUSTOMER") {
    if (account.customer?.userId !== req.auth.user.id) {
      throw new HttpError(403, "You do not have access to that account.");
    }
    return account;
  }
  await assertMember(req, account.shopId); // 403 across tenants
  return account;
}

/* -------------------------------------------------------------------- list */

const accountSortMap: Record<AccountListQuery["sort"], Prisma.CreditAccountOrderByWithRelationInput> = {
  newest: { createdAt: "desc" },
  oldest: { createdAt: "asc" },
  balance: { balance: "desc" }
};

export async function listAccounts(query: AccountListQuery, req: Request) {
  const scope = accountScope(req, query.shopId);
  await reconcile(scope); // counts and rows reflect real dates

  const where: Prisma.CreditAccountWhereInput = {
    ...scope,
    ...(query.status ? { status: query.status } : {}),
    ...(query.type ? { type: query.type } : {}),
    ...(query.customerId ? { customerId: query.customerId } : {}),
    ...(query.q
      ? {
          OR: [
            { ref: { contains: query.q, mode: "insensitive" } },
            { application: { purpose: { contains: query.q, mode: "insensitive" } } },
            { customer: { name: { contains: query.q, mode: "insensitive" } } },
            { customer: { phone: { contains: query.q } } },
            { shop: { name: { contains: query.q, mode: "insensitive" } } }
          ]
        }
      : {})
  };

  const [items, total, grouped] = await Promise.all([
    prisma.creditAccount.findMany({
      where,
      orderBy: accountSortMap[query.sort],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      include: listInclude
    }),
    prisma.creditAccount.count({ where }),
    prisma.creditAccount.groupBy({ by: ["status"], where: scope, _count: true })
  ]);

  const statusCounts: Record<AccountStatus, number> = {
    ACTIVE: 0,
    PARTIALLY_PAID: 0,
    PAID: 0,
    OVERDUE: 0,
    CANCELLED: 0
  };
  for (const g of grouped) statusCounts[g.status] = g._count;

  return {
    items: items.map(accountShape),
    total,
    page: query.page,
    limit: query.limit,
    statusCounts
  };
}

/* ------------------------------------------------------------------ detail */

export async function getAccount(id: string, req: Request) {
  const loaded = await loadScopedAccount(id, req); // scope first
  const changed = await reconcile({ id });
  const account =
    changed > 0
      ? await prisma.creditAccount.findUnique({ where: { id }, include: detailInclude })
      : loaded;
  if (!account) throw new HttpError(404, "Credit account not found.");

  return {
    account: accountShape(account),
    schedule: account.schedule.map(scheduleShape),
    payments: account.payments.map(paymentShape)
  };
}

/* ------------------------------------------------------------------ issue */

/**
 * Issues an APPROVED application: opens the credit account, copies the item
 * lines, builds the repayment schedule and marks the application DISBURSED.
 * Flat interest: principal * rate% * term/12 (matches SC.finance.totalPayable).
 */
export async function issueApplication(id: string, input: IssueInput, req: Request) {
  const app = await loadScoped(id, req); // tenancy via the application
  if (app.status !== "APPROVED") {
    throw new HttpError(400, "Only approved applications can be issued.");
  }

  const principalCents = toCents(app.amount);
  const rate = Number(app.interestRate);
  const term = app.termMonths;
  const interestCents = Math.round((principalCents * rate * term) / 1200);
  const totalCents = principalCents + interestCents;
  if (totalCents <= 0) throw new HttpError(400, "Enter the value of the credit you need.");

  // Credit-limit re-check at disbursement: the limit may have been lowered or
  // the customer may have taken on other credit since submission. This
  // application is still APPROVED here, so it is already inside `committed`.
  const customer = await prisma.customer.findUnique({
    where: { id: app.customerId },
    select: { creditLimit: true }
  });
  const limitCents = customer ? Math.round(Number(customer.creditLimit) * 100) : 0;
  if (customer && limitCents > 0) {
    const [open, committed] = await Promise.all([
      prisma.creditAccount.aggregate({
        where: { customerId: app.customerId, status: { not: "PAID" } },
        _sum: { balance: true }
      }),
      prisma.creditApplication.aggregate({
        where: { customerId: app.customerId, status: { in: ["PENDING", "APPROVED"] } },
        _sum: { amount: true }
      })
    ]);
    const exposureCents =
      Math.round(Number(open._sum.balance ?? 0) * 100) +
      Math.round(Number(committed._sum.amount ?? 0) * 100);
    if (exposureCents > limitCents) {
      throw new HttpError(
        400,
        `Issuing ${money(app.amount)} would take this customer to ${money(exposureCents / 100)} against a credit limit of ${money(
          customer.creditLimit
        )}.`
      );
    }
  }

  const startDate = new Date();
  const dueDate = addMonths(startDate, term);
  const monthlyCents = Math.round(totalCents / term);
  const scheduleRows = Array.from({ length: term }, (_, i) => ({
    installment: i + 1,
    dueDate: addMonths(startDate, i + 1),
    amountDue: fromCents(i === term - 1 ? totalCents - monthlyCents * (term - 1) : monthlyCents)
  }));

  let created!: AccountDetail; // assigned inside the transaction closure
  let updatedApp!: typeof app;
  let lastError: unknown;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await prisma.$transaction(async (tx) => {
        const ref = await nextRef(tx, "creditAccount", "ACC-", ACC_REF_BASE);
        created = await tx.creditAccount.create({
          data: {
            ref,
            applicationId: app.id,
            shopId: app.shopId,
            customerId: app.customerId,
            type: app.type,
            principal: fromCents(principalCents),
            interestRate: money(app.interestRate),
            termMonths: term,
            totalPayable: fromCents(totalCents),
            amountPaid: "0.00",
            balance: fromCents(totalCents),
            startDate,
            dueDate,
            nextDueDate: scheduleRows[0].dueDate,
            status: "ACTIVE",
            issuedById: req.auth!.user.id,
            notes: input.note || null,
            items: app.items.length
              ? {
                  create: app.items.map((i) => ({
                    name: i.name,
                    quantity: i.quantity,
                    unitPrice: i.unitPrice
                  }))
                }
              : undefined,
            schedule: { create: scheduleRows }
          },
          include: detailInclude
        });
        updatedApp = await tx.creditApplication.update({
          where: { id: app.id },
          data: { status: "DISBURSED", issuedAt: startDate, dueDate },
          include: appInclude
        });
      });
      break;
    } catch (err) {
      lastError = err;
      const isRefCollision =
        err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
      if (!isRefCollision) throw err;
      const target = String(err.meta?.target ?? "");
      if (target.includes("applicationId")) {
        // A concurrent issue of the SAME application won the race - one
        // account per application, so surface it as a clean conflict.
        throw new HttpError(409, "This application has already been issued.");
      }
      // Otherwise it was an ACC- ref collision: retry with the next ref.
    }
  }
  if (!created || !updatedApp) throw lastError;

  const shopName = app.shop?.name ?? "the shop";
  const customerName = app.customer?.name ?? "customer";

  await audit({
    actorId: req.auth!.user.id,
    actorName: req.auth!.user.name,
    actorRole: req.auth!.user.role,
    action: `Issued credit ${created.ref}`,
    detail: `${app.type === "GOODS" ? "Goods credit" : "Cash loan"} of ${money(app.amount)} issued to ${customerName}.`,
    type: "ACCOUNT",
    shopId: app.shopId
  });

  await prisma.notification.create({
    data: {
      audience: "CUSTOMER",
      customerId: app.customerId,
      shopId: app.shopId,
      title: app.type === "GOODS" ? "Goods credit issued" : "Cash loan disbursed",
      body: `${money(app.amount)} from ${shopName} is now active. Total payable ${money(
        created.totalPayable
      )} over ${term} ${term === 1 ? "month" : "months"}.`,
      type: "SUCCESS",
      icon: "fa-truck-fast",
      href: `customer/credit-details.html?id=${created.id}`
    }
  });

  return { account: accountShape(created), application: appShape(updatedApp) };
}

/* ----------------------------------------------------------- repayments */

const METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: "Cash",
  MOBILE: "Mobile money",
  BANK: "Bank transfer",
  CARD: "Card"
};

/**
 * Records a repayment against an account inside one transaction: the payment,
 * its principal/interest allocation, earliest-first installment settlement and
 * the account balances/status all move together.
 */
export async function recordPayment(id: string, input: RecordPaymentInput, req: Request) {
  const account = await loadScopedAccount(id, req); // scope BEFORE validation
  if (!req.auth) throw new HttpError(401, "Sign in to continue.");

  const cents = toCents(input.amount);
  if (!Number.isFinite(cents) || cents <= 0) {
    throw new HttpError(400, "Enter a repayment amount greater than zero.");
  }
  const balanceCents = toCents(account.balance);
  if (balanceCents <= 0) throw new HttpError(400, "This account is already settled.");
  if (cents > balanceCents) {
    throw new HttpError(400, `Repayment cannot exceed the outstanding balance of ${money(account.balance)}.`);
  }

  let paidAt: Date | null = null;
  if (input.date) {
    const [y, m, d] = input.date.split("-").map(Number);
    const parsed = new Date(y, m - 1, d);
    if (parsed.getFullYear() !== y || parsed.getMonth() !== m - 1 || parsed.getDate() !== d) {
      throw new HttpError(400, "Enter a valid payment date.");
    }
    if (parsed.getTime() > startOfToday().getTime()) {
      throw new HttpError(400, "Payment date cannot be in the future.");
    }
    paidAt = parsed;
  }

  // Replay protection: the same key never applies twice.
  if (input.idempotencyKey) {
    const existing = await prisma.payment.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      include: paymentInclude
    });
    if (existing) {
      if (existing.accountId !== id) {
        throw new HttpError(409, "That idempotency key was already used for another account.");
      }
      const fresh = await prisma.creditAccount.findUnique({ where: { id }, include: detailInclude });
      if (!fresh) throw new HttpError(404, "Credit account not found.");
      return { payment: paymentShape(existing), account: accountShape(fresh), duplicate: true };
    }
  }

  const methodLabel = METHOD_LABELS[input.method];

  let result!: { payment: PaymentWithRelations; account: AccountDetail };
  let lastError: unknown;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      result = await prisma.$transaction(async (tx) => {
        // Row lock: concurrent repayments on the same account serialise here,
        // so the balance re-read below can't race another writer (the audit's
        // read-then-write double-spend).
        const locked = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM "CreditAccount" WHERE id = ${id} FOR UPDATE
        `;
        if (locked.length === 0) throw new HttpError(404, "Credit account not found.");

        // Re-read inside the transaction: balance may have moved.
        const fresh = await tx.creditAccount.findUniqueOrThrow({
          where: { id },
          include: detailInclude
        });
        const liveBalance = toCents(fresh.balance);
        if (liveBalance <= 0) throw new HttpError(400, "This account is already settled.");
        if (cents > liveBalance) {
          throw new HttpError(
            400,
            `Repayment cannot exceed the outstanding balance of ${money(fresh.balance)}.`
          );
        }

        // Principal/interest split: pro-rata, except the payment that settles
        // the account (mirrors SC.flows.recordRepayment).
        const principalCents = toCents(fresh.principal);
        const totalCents = toCents(fresh.totalPayable);
        const prior = await tx.paymentAllocation.aggregate({
          where: { accountId: id },
          _sum: { principalPortion: true }
        });
        const principalPaidCents = toCents(prior._sum.principalPortion);
        let principalPortion: number;
        if (cents >= liveBalance) {
          principalPortion = Math.max(0, principalCents - principalPaidCents);
        } else {
          principalPortion = Math.round((cents * principalCents) / totalCents);
        }
        if (principalPortion > cents) principalPortion = cents;
        const interestPortion = cents - principalPortion;

        const ref = await nextRef(tx, "payment", "PAY-", PAY_REF_BASE);
        const created = await tx.payment.create({
          data: {
            ref,
            idempotencyKey: input.idempotencyKey ?? null,
            accountId: id,
            shopId: fresh.shopId,
            customerId: fresh.customerId,
            amount: fromCents(cents),
            method: input.method,
            note: input.note ?? null,
            paidAt: paidAt ?? new Date(),
            recordedById: req.auth!.user.id
          }
        });
        await tx.paymentAllocation.create({
          data: {
            paymentId: created.id,
            accountId: id,
            principalPortion: fromCents(principalPortion),
            interestPortion: fromCents(interestPortion)
          }
        });
        // Earliest-first installment settlement.
        const today = startOfToday();
        const open = await tx.repaymentSchedule.findMany({
          where: { accountId: id, status: { not: "PAID" } },
          orderBy: { installment: "asc" }
        });
        let remaining = cents;
        const finalPaid = new Map<string, number>();
        for (const row of open) {
          if (remaining <= 0) break;
          const due = toCents(row.amountDue);
          const paid = toCents(row.amountPaid);
          const take = Math.min(remaining, due - paid);
          if (take <= 0) continue;
          const newPaid = paid + take;
          remaining -= take;
          finalPaid.set(row.id, newPaid);
          const fullyPaid = newPaid >= due;
          await tx.repaymentSchedule.update({
            where: { id: row.id },
            data: {
              amountPaid: fromCents(newPaid),
              status: fullyPaid
                ? "PAID"
                : row.dueDate.getTime() < today.getTime()
                  ? "OVERDUE"
                  : newPaid > 0
                    ? "PARTIALLY_PAID"
                    : "PENDING",
              paidAt: fullyPaid ? (paidAt ?? new Date()) : null
            }
          });
        }

        const newAmountPaidCents = toCents(fresh.amountPaid) + cents;
        const newBalanceCents = totalCents - newAmountPaidCents;
        const nextRow = open.find(
          (row) => (finalPaid.get(row.id) ?? toCents(row.amountPaid)) < toCents(row.amountDue)
        );
        const nextDueDate = nextRow ? nextRow.dueDate : null;
        let status: AccountStatus;
        if (newBalanceCents <= 0) {
          status = "PAID";
        } else if (nextDueDate && nextDueDate.getTime() < today.getTime()) {
          status = "OVERDUE";
        } else {
          status = newAmountPaidCents > 0 ? "PARTIALLY_PAID" : "ACTIVE";
        }

        const updated = await tx.creditAccount.update({
          where: { id },
          data: {
            amountPaid: fromCents(newAmountPaidCents),
            balance: fromCents(Math.max(0, newBalanceCents)),
            status,
            nextDueDate: status === "PAID" ? null : nextDueDate
          },
          include: detailInclude
        });

        const receiptRef = await nextRef(tx, "receipt", "RCT-", RCT_REF_BASE);
        const receipt = await tx.receipt.create({
          data: {
            ref: receiptRef,
            paymentId: created.id,
            accountId: id,
            shopId: fresh.shopId,
            customerId: fresh.customerId,
            amount: fromCents(cents),
            method: input.method,
            balanceAfter: fromCents(Math.max(0, newBalanceCents)),
            issuedById: req.auth!.user.id
          }
        });
        const customerName = fresh.customer?.name ?? "Customer";
        const amountLabel = `TZS ${fromCents(cents)}`;
        await tx.notification.createMany({
          data: [
            {
              audience: "CUSTOMER",
              customerId: fresh.customerId,
              shopId: fresh.shopId,
              title: "Payment received",
              body: `We received ${amountLabel} towards ${fresh.ref}. Remaining balance ${money(updated.balance)}.`,
              type: "SUCCESS",
              icon: "fa-hand-holding-dollar",
              href: `customer/credit-details.html?id=${fresh.id}`
            },
            {
              audience: "CUSTOMER",
              customerId: fresh.customerId,
              shopId: fresh.shopId,
              title: "Receipt ready",
              body: `Receipt ${receipt.ref} for ${amountLabel} is available to view and print.`,
              type: "INFO",
              icon: "fa-receipt",
              href: "customer/receipts.html"
            },
            {
              audience: "SHOP",
              shopId: fresh.shopId,
              title: "Repayment received",
              body: `${amountLabel} was recorded against ${fresh.ref} for ${customerName}.`,
              type: "SUCCESS",
              icon: "fa-hand-holding-dollar",
              href: `shop/receipts.html?id=${receipt.id}`
            }
          ]
        });
        // Include the receipt created above in the payment response.
        const payment = await tx.payment.findUniqueOrThrow({
          where: { id: created.id },
          include: paymentInclude
        });

        return { payment, account: updated };
      });
      break;
    } catch (err) {
      lastError = err;
      if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== "P2002") throw err;
      const target = String(err.meta?.target ?? "");
      if (target.includes("idempotencyKey") && input.idempotencyKey) {
        // A concurrent duplicate won the race - return its payment.
        const existing = await prisma.payment.findUnique({
          where: { idempotencyKey: input.idempotencyKey },
          include: paymentInclude
        });
        const fresh = await prisma.creditAccount.findUnique({ where: { id }, include: detailInclude });
        if (existing && fresh) {
          return { payment: paymentShape(existing), account: accountShape(fresh), duplicate: true };
        }
      }
      if (!target.includes("ref")) throw err; // only ref collisions are retryable
    }
  }

  if (!result) throw lastError;
  const done = result;
  await audit({
    actorId: req.auth!.user.id,
    actorName: req.auth!.user.name,
    actorRole: req.auth!.user.role,
    action: `Recorded repayment ${done.payment.ref}`,
    detail: `${fromCents(cents)} ${methodLabel} received from ${
      account.customer?.name ?? "customer"
    } for ${account.ref}.`,
    type: "REPAYMENT",
    shopId: account.shopId
  });

  return { payment: paymentShape(done.payment), account: accountShape(done.account), duplicate: false };
}

/* ------------------------------------------------------------- reminders */

/**
 * Sends an in-app payment reminder for the next unpaid installment. Honours
 * the customer's notification preference when they have a portal login.
 */
export async function sendReminder(id: string, req: Request) {
  const account = await loadScopedAccount(id, req); // scope BEFORE validation
  if (!req.auth) throw new HttpError(401, "Sign in to continue.");
  if (account.status === "PAID") {
    throw new HttpError(400, "This account is already settled - no reminder needed.");
  }

  const customer = await prisma.customer.findUnique({
    where: { id: account.customerId },
    include: { user: { select: { name: true, notificationsEnabled: true } } }
  });
  if (customer?.user && !customer.user.notificationsEnabled) {
    throw new HttpError(400, `${customer.name} has turned off in-app notifications.`);
  }

  const next = account.schedule.find((s) => s.status !== "PAID") ?? null;
  const dueLabel = next
    ? `Installment ${next.installment} of ${money(next.amountDue)} is due on ${next.dueDate.toDateString()}.`
    : `A balance of ${money(account.balance)} is outstanding.`;

  const notification = await prisma.notification.create({
    data: {
      audience: "CUSTOMER",
      customerId: account.customerId,
      shopId: account.shopId,
      title: "Payment reminder",
      body: `${account.ref}: ${dueLabel} Please plan your repayment.`,
      type: "WARNING",
      icon: "fa-bell",
      href: `customer/credit-details.html?id=${account.id}`
    }
  });

  await audit({
    actorId: req.auth.user.id,
    actorName: req.auth.user.name,
    actorRole: req.auth.user.role,
    action: "Sent payment reminder",
    detail: `Reminder for ${account.ref} sent to ${customer?.name ?? "customer"}.`,
    type: "ACCOUNT",
    shopId: account.shopId
  });

  return { ok: true as const, notification: { id: notification.id, title: notification.title } };
}

/* ---------------------------------------------------------- payments list */

const paymentSortMap: Record<PaymentListQuery["sort"], Prisma.PaymentOrderByWithRelationInput> = {
  newest: { paidAt: "desc" },
  oldest: { paidAt: "asc" },
  amount: { amount: "desc" }
};

export async function listPayments(query: PaymentListQuery, req: Request) {
  const scope = paymentScope(req, query.shopId);
  const where: Prisma.PaymentWhereInput = {
    ...scope,
    ...(query.method ? { method: query.method } : {}),
    ...(query.accountId ? { accountId: query.accountId } : {}),
    ...(query.customerId ? { customerId: query.customerId } : {}),
    ...(query.q
      ? {
          OR: [
            { ref: { contains: query.q, mode: "insensitive" } },
            { note: { contains: query.q, mode: "insensitive" } },
            { account: { ref: { contains: query.q, mode: "insensitive" } } },
            { customer: { name: { contains: query.q, mode: "insensitive" } } },
            { customer: { phone: { contains: query.q } } }
          ]
        }
      : {})
  };

  const monthStart = (() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  })();

  const [items, total, overall, thisMonth, byMethod] = await Promise.all([
    prisma.payment.findMany({
      where,
      orderBy: paymentSortMap[query.sort],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      include: paymentInclude
    }),
    prisma.payment.count({ where }),
    prisma.payment.aggregate({ where, _sum: { amount: true }, _count: true }),
    prisma.payment.aggregate({ where: { ...where, paidAt: { gte: monthStart } }, _sum: { amount: true } }),
    prisma.payment.groupBy({ by: ["method"], where, _sum: { amount: true }, _count: true })
  ]);

  return {
    items: items.map(paymentShape),
    total,
    page: query.page,
    limit: query.limit,
    stats: {
      collectedTotal: money(overall._sum.amount),
      collectedMonth: money(thisMonth._sum.amount),
      count: overall._count,
      methods: Object.fromEntries(
        byMethod.map((g) => [g.method, { count: g._count, total: money(g._sum.amount) }])
      )
    }
  };
}
