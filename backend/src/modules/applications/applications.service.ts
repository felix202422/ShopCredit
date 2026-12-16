import { Request } from "express";
import { Prisma, CreditApplication, ApplicationStatus } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { HttpError } from "../../middleware/errorHandler";
import { audit } from "../../lib/audit";
import { money } from "../../lib/validation";
import { assertMember } from "../shops/shops.service";
import {
  ApplicationListQuery,
  CancelInput,
  DecideInput,
  RejectInput,
  SubmitApplicationInput
} from "./applications.schemas";

type Auth = NonNullable<Request["auth"]>;

const REF_BASE = 2041; // mirrors the frontend's first seeded reference

/* ------------------------------------------------------------- serializing */

export const appInclude = {
  customer: { select: { id: true, name: true, phone: true, userId: true } },
  shop: { select: { id: true, name: true, city: true } },
  reviewedBy: { select: { id: true, name: true } },
  items: { orderBy: { id: "asc" as const } },
  account: { select: { id: true, ref: true, status: true } }
} satisfies Prisma.CreditApplicationInclude;

type AppWithRelations = Prisma.CreditApplicationGetPayload<{ include: typeof appInclude }>;

export function appShape(a: AppWithRelations) {
  return {
    id: a.id,
    ref: a.ref,
    shopId: a.shopId,
    customerId: a.customerId,
    type: a.type,
    amount: money(a.amount),
    termMonths: a.termMonths,
    interestRate: money(a.interestRate),
    purpose: a.purpose,
    channel: a.channel,
    status: a.status,
    decisionNote: a.decisionNote,
    decidedAt: a.decidedAt,
    issuedAt: a.issuedAt,
    dueDate: a.dueDate,
    submittedById: a.submittedById,
    createdAt: a.createdAt,
    updatedAt: a.updatedAt,
    customer: a.customer
      ? { id: a.customer.id, name: a.customer.name, phone: a.customer.phone }
      : null,
    customerName: a.customer?.name ?? null,
    shop: a.shop ? { id: a.shop.id, name: a.shop.name, city: a.shop.city } : null,
    shopName: a.shop?.name ?? null,
    reviewedByName: a.reviewedBy?.name ?? null,
    items: a.items.map((i) => ({
      id: i.id,
      name: i.name,
      qty: i.quantity,
      unitPrice: money(i.unitPrice)
    })),
    account: a.account ? { id: a.account.id, ref: a.account.ref, status: a.account.status } : null
  };
}

/* --------------------------------------------------------------- ref codes */

/** Next APP-#### in sequence (frontend starts at 2041). */
async function nextRef(): Promise<string> {
  const rows = await prisma.creditApplication.findMany({
    where: { ref: { startsWith: "APP-" } },
    select: { ref: true }
  });
  let max = REF_BASE - 1;
  for (const r of rows) {
    const n = Number(r.ref.slice(4));
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `APP-${max + 1}`;
}

/** Creates the application, retrying if two writers pick the same ref. */
async function createWithRef(
  data: Omit<Prisma.CreditApplicationUncheckedCreateInput, "ref">,
  items: Array<{ name: string; quantity: number; unitPrice: string }>
): Promise<AppWithRelations> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const ref = await nextRef();
      return await prisma.creditApplication.create({
        data: { ...data, ref, items: { create: items } },
        include: appInclude
      });
    } catch (err) {
      lastError = err;
      const isRefCollision =
        err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
      if (!isRefCollision) throw err;
    }
  }
  throw lastError;
}

/* ------------------------------------------------------------------ scoping */

/**
 * Loads an application and verifies the caller may act on it.
 * ADMIN -> platform scope; CUSTOMER -> only their own record;
 * SHOP/ATTENDANT -> membership of that application's shop (fail closed).
 */
export async function loadScoped(id: string, req: Request): Promise<AppWithRelations> {
  if (!req.auth) throw new HttpError(401, "Sign in to continue.");
  const app = await prisma.creditApplication.findUnique({ where: { id }, include: appInclude });
  if (!app) throw new HttpError(404, "Application not found.");

  const role = req.auth.user.role;
  if (role === "ADMIN") return app;
  if (role === "CUSTOMER") {
    if (app.customer?.userId !== req.auth.user.id) {
      throw new HttpError(403, "You do not have access to that application.");
    }
    return app;
  }
  await assertMember(req, app.shopId); // 403 across tenants
  return app;
}

/* -------------------------------------------------------------------- list */

function scopeWhere(req: Request, query: ApplicationListQuery): Prisma.CreditApplicationWhereInput {
  const role = req.auth!.user.role;

  if (role === "ADMIN") {
    return query.shopId ? { shopId: query.shopId } : {};
  }
  if (role === "CUSTOMER") {
    return { customer: { userId: req.auth!.user.id } };
  }
  if (!req.shopId) throw new HttpError(403, "You are not linked to an active shop.");
  if (query.shopId && query.shopId !== req.shopId) {
    throw new HttpError(403, "You do not have access to that shop.");
  }
  return { shopId: req.shopId };
}

const sortMap: Record<ApplicationListQuery["sort"], Prisma.CreditApplicationOrderByWithRelationInput> = {
  newest: { createdAt: "desc" },
  oldest: { createdAt: "asc" },
  amount: { amount: "desc" }
};

export async function listApplications(query: ApplicationListQuery, req: Request) {
  const scope = scopeWhere(req, query);
  const where: Prisma.CreditApplicationWhereInput = {
    ...scope,
    ...(query.status ? { status: query.status } : {}),
    ...(query.type ? { type: query.type } : {}),
    ...(query.customerId ? { customerId: query.customerId } : {}),
    ...(query.q
      ? {
          OR: [
            { ref: { contains: query.q, mode: "insensitive" } },
            { purpose: { contains: query.q, mode: "insensitive" } },
            { customer: { name: { contains: query.q, mode: "insensitive" } } },
            { customer: { phone: { contains: query.q } } }
          ]
        }
      : {})
  };

  const [items, total, grouped] = await Promise.all([
    prisma.creditApplication.findMany({
      where,
      orderBy: sortMap[query.sort],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      include: appInclude
    }),
    prisma.creditApplication.count({ where }),
    prisma.creditApplication.groupBy({ by: ["status"], where: scope, _count: true })
  ]);

  const statusCounts: Record<ApplicationStatus, number> = {
    PENDING: 0,
    APPROVED: 0,
    REJECTED: 0,
    DISBURSED: 0,
    CANCELLED: 0
  };
  for (const g of grouped) statusCounts[g.status] = g._count;

  return {
    items: items.map(appShape),
    total,
    page: query.page,
    limit: query.limit,
    statusCounts
  };
}

/* ------------------------------------------------------------------ detail */

export async function getApplication(id: string, req: Request) {
  const app = await loadScoped(id, req);
  return {
    application: appShape(app),
    submittedByName: app.submittedById
      ? (await prisma.user.findUnique({ where: { id: app.submittedById }, select: { name: true } }))
          ?.name ?? null
      : null
  };
}

/* ------------------------------------------------------------------ submit */

function centsFrom(items: Array<{ qty: number; unitPrice: string }>): number {
  // Integer-cent math: never accumulate float error into a DECIMAL column.
  return items.reduce((sum, i) => sum + i.qty * Math.round(Number(i.unitPrice) * 100), 0);
}

export async function submitApplication(input: SubmitApplicationInput, req: Request) {
  if (!req.auth) throw new HttpError(401, "Sign in to continue.");
  const role = req.auth.user.role;
  if (role === "ADMIN") {
    throw new HttpError(403, "Platform administrators do not submit credit applications.");
  }

  let shopId: string;
  let channel: string;
  let customerId = input.customerId;

  if (role === "CUSTOMER") {
    // Portal applicants can only apply as themselves, at a named shop.
    if (!input.shopId) throw new HttpError(400, "Choose the shop you are applying to.");
    shopId = input.shopId;
    channel = "Customer portal";
    const own = await prisma.customer.findFirst({ where: { userId: req.auth.user.id } });
    if (!own) throw new HttpError(403, "Your account is not linked to a customer record yet.");
    if (own.id !== customerId) {
      throw new HttpError(403, "You can only submit applications for your own account.");
    }
  } else {
    // Desk submissions always land on the caller's scoped shop.
    if (!req.shopId) throw new HttpError(403, "You are not linked to an active shop.");
    shopId = req.shopId;
    channel = "In shop";
  }

  const shop = await prisma.shop.findUnique({ where: { id: shopId } });
  if (!shop) throw new HttpError(404, "Shop not found.");
  if (shop.status !== "ACTIVE") {
    throw new HttpError(400, "This shop is not accepting applications right now.");
  }

  const customer = await prisma.customer.findUnique({ where: { id: customerId } });
  if (!customer || customer.shopId !== shopId) {
    throw new HttpError(400, "That customer is not registered at this shop.");
  }
  if (customer.status !== "ACTIVE") {
    throw new HttpError(400, "That customer record is inactive.");
  }

  // --- amount + items -------------------------------------------------------
  let amount: string;
  let itemRows: Array<{ name: string; quantity: number; unitPrice: string }> = [];

  if (input.type === "GOODS") {
    if (!input.items || input.items.length === 0) {
      throw new HttpError(400, "Add at least one item for goods credit.");
    }
    const cents = centsFrom(input.items);
    if (cents <= 0) throw new HttpError(400, "Enter the value of the credit you need.");
    amount = (cents / 100).toFixed(2);
    itemRows = input.items.map((i) => ({
      name: i.name,
      quantity: i.qty,
      unitPrice: i.unitPrice
    }));
  } else {
    if (!input.amount) {
      throw new HttpError(400, "Enter the value of the credit you need.");
    }
    const cents = Math.round(Number(input.amount) * 100);
    if (cents <= 0) throw new HttpError(400, "Enter the value of the credit you need.");
    amount = (cents / 100).toFixed(2);
  }

  // Shop ceiling applies to BOTH channels (goods credit used to slip past it).
  const amountCents = Math.round(Number(amount) * 100);
  if (amountCents > Math.round(Number(shop.maxLimit) * 100)) {
    throw new HttpError(
      400,
      `Requested amount is above this shop's maximum of ${money(shop.maxLimit)}.`
    );
  }

  // Customer credit limit (0 = no limit set): this request plus everything
  // already open or committed for the customer must fit inside it.
  const limitCents = Math.round(Number(customer.creditLimit) * 100);
  if (limitCents > 0) {
    const [open, committed] = await Promise.all([
      prisma.creditAccount.aggregate({
        where: { customerId, status: { not: "PAID" } },
        _sum: { balance: true }
      }),
      prisma.creditApplication.aggregate({
        where: { customerId, status: { in: ["PENDING", "APPROVED"] } },
        _sum: { amount: true }
      })
    ]);
    const exposureCents =
      Math.round(Number(open._sum.balance ?? 0) * 100) +
      Math.round(Number(committed._sum.amount ?? 0) * 100) +
      amountCents;
    if (exposureCents > limitCents) {
      throw new HttpError(
        400,
        `This request would put ${customer.name} at ${money(exposureCents / 100)} against a credit limit of ${money(
          customer.creditLimit
        )}.`
      );
    }
  }

  // --- term -----------------------------------------------------------------
  const term = input.termMonths;
  if (term < shop.minTerm || term > shop.maxTerm) {
    throw new HttpError(400, `Choose a term between ${shop.minTerm} and ${shop.maxTerm} months.`);
  }

  const application = await createWithRef(
    {
      shopId,
      customerId,
      type: input.type,
      amount,
      termMonths: term,
      interestRate: shop.defaultRate, // snapshot at submission
      purpose: input.purpose || null,
      channel,
      status: "PENDING",
      submittedById: req.auth.user.id
    },
    itemRows
  );

  await prisma.notification.create({
    data: {
      audience: "SHOP",
      shopId,
      title: "New credit application",
      body: `${customer.name} submitted ${input.type === "GOODS" ? "a goods credit" : "a cash loan"} request worth ${money(application.amount)}.`,
      type: "INFO",
      icon: "fa-file-signature",
      href: `shop/application-details.html?id=${application.id}`
    }
  });

  await audit({
    actorId: req.auth.user.id,
    actorName: req.auth.user.name,
    actorRole: req.auth.user.role,
    action: `New application ${application.ref}`,
    detail: `${customer.name} applied for ${money(application.amount)} ${input.type === "GOODS" ? "goods credit" : "cash loan"} at ${shop.name}.`,
    type: "APPLICATION",
    shopId
  });

  return { application: appShape(application) };
}

/* ---------------------------------------------------------------- decisions */

type Decision = "approve" | "reject";

/**
 * Approve / reject a PENDING application. Decisions belong to the shop owner
 * (or admin) - attendants are view-only on review, matching the frontend.
 */
export async function decide(
  id: string,
  input: DecideInput | RejectInput,
  req: Request,
  action: Decision
): Promise<{ application: ReturnType<typeof appShape> }> {
  if (!req.auth) throw new HttpError(401, "Sign in to continue.");
  const role = req.auth.user.role;
  if (role !== "SHOP" && role !== "ADMIN") {
    throw new HttpError(403, "Only the shop owner can decide on applications.");
  }

  const app = await loadScoped(id, req); // scope BEFORE anything else
  if (app.status !== "PENDING") {
    throw new HttpError(400, "This application has already been decided.");
  }

  const reason = action === "reject" ? (input as RejectInput).reason : undefined;
  const note = action === "approve" ? (input as DecideInput).note || null : reason!;
  const status: ApplicationStatus = action === "approve" ? "APPROVED" : "REJECTED";

  const updated = await prisma.creditApplication.update({
    where: { id: app.id },
    data: { status, decidedAt: new Date(), decisionNote: note, reviewedById: req.auth.user.id },
    include: appInclude
  });

  const typeLabel = app.type === "GOODS" ? "goods credit" : "cash loan";

  await audit({
    actorId: req.auth.user.id,
    actorName: req.auth.user.name,
    actorRole: req.auth.user.role,
    action: `${action === "approve" ? "Approved" : "Rejected"} application ${app.ref}`,
    detail:
      action === "approve"
        ? `${app.type === "GOODS" ? "Goods credit" : "Cash loan"} of ${money(app.amount)} approved for ${app.customer?.name ?? "customer"}.`
        : `Reason: ${reason}`,
    type: "APPLICATION",
    shopId: app.shopId
  });

  await prisma.notification.create({
    data: {
      audience: "CUSTOMER",
      customerId: app.customerId,
      shopId: app.shopId,
      title: action === "approve" ? "Your application was approved" : "Application not approved",
      body:
        action === "approve"
          ? `The ${money(app.amount)} ${typeLabel} from ${app.shop?.name ?? "the shop"} is approved. Visit the shop to complete issuance.`
          : `Your request for ${money(app.amount)} was not approved. Reason: ${reason}`,
      type: action === "approve" ? "SUCCESS" : "WARNING",
      icon: action === "approve" ? "fa-circle-check" : "fa-circle-xmark",
      href: `customer/application-details.html?id=${app.id}`
    }
  });

  return { application: appShape(updated) };
}

/* ------------------------------------------------------------------ cancel */

/** Withdraw a PENDING application: by its customer, its submitter, or the shop owner. */
export async function cancelApplication(id: string, input: CancelInput, req: Request) {
  if (!req.auth) throw new HttpError(401, "Sign in to continue.");
  const app = await loadScoped(id, req); // scope: own record / shop member / admin
  const role = req.auth.user.role;

  if (app.status !== "PENDING") {
    throw new HttpError(400, "Only pending applications can be cancelled.");
  }

  // CUSTOMER: loadScoped already proved it is their own record.
  // SHOP / ADMIN: members of the application's shop.
  // ATTENDANT: only the desk user who submitted it.
  const isSubmitter = app.submittedById === req.auth.user.id;
  if (role === "ATTENDANT" && !isSubmitter) {
    throw new HttpError(403, "Only the submitter or the shop owner can cancel this application.");
  }

  const updated = await prisma.creditApplication.update({
    where: { id: app.id },
    data: {
      status: "CANCELLED",
      decidedAt: new Date(),
      decisionNote: input.reason || "Cancelled before review.",
      reviewedById: role === "SHOP" || role === "ADMIN" ? req.auth.user.id : app.reviewedById
    },
    include: appInclude
  });

  await audit({
    actorId: req.auth.user.id,
    actorName: req.auth.user.name,
    actorRole: req.auth.user.role,
    action: `Cancelled application ${app.ref}`,
    detail: input.reason || "Withdrawn before a decision was made.",
    type: "APPLICATION",
    shopId: app.shopId
  });

  const cancelledByShop = role === "SHOP" || role === "ATTENDANT" || role === "ADMIN";
  await prisma.notification.create({
    data: cancelledByShop
      ? {
          audience: "CUSTOMER",
          customerId: app.customerId,
          shopId: app.shopId,
          title: "Application withdrawn",
          body: `${app.ref} for ${money(app.amount)} was withdrawn before a decision was made.`,
          type: "WARNING",
          icon: "fa-circle-xmark",
          href: `customer/application-details.html?id=${app.id}`
        }
      : {
          audience: "SHOP",
          shopId: app.shopId,
          title: "Application withdrawn",
          body: `${app.ref} for ${money(app.amount)} was withdrawn by the customer.`,
          type: "WARNING",
          icon: "fa-circle-xmark",
          href: `shop/application-details.html?id=${app.id}`
        }
  });

  return { application: appShape(updated) };
}
