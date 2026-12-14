import { Request } from "express";
import { Prisma, Shop, ShopStatus } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { HttpError } from "../../middleware/errorHandler";
import { audit } from "../../lib/audit";
import { randomToken } from "../../lib/tokens";
import { hashPassword } from "../../lib/password";
import { money } from "../../lib/validation";
import {
  AddStaffInput,
  SetShopStatusInput,
  ShopListQuery,
  UpdateSettingsInput,
  UpdateShopInput,
  UpdateStaffInput
} from "./shops.schemas";

/* ------------------------------------------------------------- scope checks */

async function activeMembership(userId: string, shopId: string) {
  return prisma.shopMembership.findFirst({ where: { userId, shopId, status: "ACTIVE" } });
}

/** Caller may act inside this shop (admin = platform scope, everyone else needs a membership). */
export async function assertMember(req: Request, shopId: string): Promise<void> {
  if (!req.auth) throw new HttpError(401, "Sign in to continue.");
  if (req.auth.user.role === "ADMIN") return;
  const m = await activeMembership(req.auth.user.id, shopId);
  if (!m) throw new HttpError(403, "You do not have access to that shop.");
}

/** Caller owns this shop (or is admin). Attendants never pass. */
export async function assertOwner(req: Request, shopId: string): Promise<void> {
  if (!req.auth) throw new HttpError(401, "Sign in to continue.");
  if (req.auth.user.role === "ADMIN") return;
  const m = await activeMembership(req.auth.user.id, shopId);
  if (!m) throw new HttpError(403, "You do not have access to that shop.");
  if (m.role !== "SHOP") {
    throw new HttpError(403, "Only the shop owner can do that.");
  }
}

/* ------------------------------------------------------------- serializing */

function shopShape(s: Shop) {
  return {
    id: s.id,
    name: s.name,
    category: s.category,
    phone: s.phone,
    email: s.email,
    address: s.address,
    city: s.city,
    description: s.description,
    status: s.status,
    rating: s.rating,
    reviews: s.reviews,
    defaultRate: money(s.defaultRate),
    maxLimit: money(s.maxLimit),
    minTerm: s.minTerm,
    maxTerm: s.maxTerm,
    joinedAt: s.joinedAt,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt
  };
}

async function findShop(id: string): Promise<Shop> {
  const shop = await prisma.shop.findUnique({ where: { id } });
  if (!shop) throw new HttpError(404, "Shop not found.");
  return shop;
}

/* ---------------------------------------------------------------- directory */

const sortMap: Record<ShopListQuery["sort"], Prisma.ShopOrderByWithRelationInput> = {
  newest: { joinedAt: "desc" },
  oldest: { joinedAt: "asc" },
  rating: { rating: "desc" },
  name: { name: "asc" }
};

export async function listShops(query: ShopListQuery, isAdmin: boolean) {
  const where: Prisma.ShopWhereInput = {
    // Anonymous and non-admin callers only ever see the live directory.
    status: query.status && isAdmin ? query.status : "ACTIVE",
    ...(query.category ? { category: query.category } : {}),
    ...(query.city ? { city: query.city } : {}),
    ...(query.q
      ? {
          OR: [
            { name: { contains: query.q, mode: "insensitive" } },
            { city: { contains: query.q, mode: "insensitive" } },
            { category: { contains: query.q, mode: "insensitive" } },
            { address: { contains: query.q, mode: "insensitive" } },
            { description: { contains: query.q, mode: "insensitive" } }
          ]
        }
      : {})
  };

  const [items, total, categories, cities] = await Promise.all([
    prisma.shop.findMany({
      where,
      orderBy: sortMap[query.sort],
      skip: (query.page - 1) * query.limit,
      take: query.limit
    }),
    prisma.shop.count({ where }),
    prisma.shop.findMany({
      where: { status: "ACTIVE" },
      distinct: ["category"],
      select: { category: true },
      orderBy: { category: "asc" }
    }),
    prisma.shop.findMany({
      where: { status: "ACTIVE" },
      distinct: ["city"],
      select: { city: true },
      orderBy: { city: "asc" }
    })
  ]);

  return {
    items: items.map(shopShape),
    total,
    page: query.page,
    limit: query.limit,
    facets: {
      categories: categories.map((c) => c.category),
      cities: cities.map((c) => c.city)
    }
  };
}

export async function getShop(id: string, req: Request) {
  const shop = await findShop(id);

  if (shop.status !== "ACTIVE") {
    // Hidden from the public directory; visible to its members and admins.
    const visible =
      req.auth?.user.role === "ADMIN" ||
      (req.auth ? Boolean(await activeMembership(req.auth.user.id, id)) : false);
    if (!visible) throw new HttpError(404, "Shop not found.");
  }

  const owner = await prisma.user.findUnique({
    where: { id: shop.ownerId },
    select: { name: true, phone: true, email: true }
  });

  return { shop: { ...shopShape(shop), owner: owner ? { name: owner.name } : null } };
}

/* ------------------------------------------------------------------ profile */

export async function updateProfile(id: string, input: UpdateShopInput, req: Request) {
  await assertOwner(req, id);
  const shop = await findShop(id);

  const updated = await prisma.shop.update({ where: { id }, data: input });

  await audit({
    actorId: req.auth!.user.id,
    actorName: req.auth!.user.name,
    actorRole: req.auth!.user.role,
    action: "Updated shop profile",
    detail: `Profile details for "${shop.name}" were updated.`,
    type: "SHOP",
    shopId: id
  });

  return { shop: shopShape(updated) };
}

/* ---------------------------------------------------------------- settings */

export async function getSettings(id: string, req: Request) {
  await assertOwner(req, id);
  const shop = await findShop(id);
  const setting = await prisma.shopSetting.findUnique({ where: { shopId: id } });

  return {
    terms: {
      defaultRate: money(shop.defaultRate),
      maxLimit: money(shop.maxLimit),
      minTerm: shop.minTerm,
      maxTerm: shop.maxTerm
    },
    prefs: setting
      ? {
          graceDays: setting.graceDays,
          autoReminders: setting.autoReminders,
          smsAlerts: setting.smsAlerts,
          emailReceipts: setting.emailReceipts
        }
      : null
  };
}

export async function updateSettings(id: string, input: UpdateSettingsInput, req: Request) {
  await assertOwner(req, id);
  const shop = await findShop(id);

  const { graceDays, autoReminders, smsAlerts, emailReceipts, ...terms } = input;

  const updated = await prisma.$transaction(async (tx) => {
    const s = await tx.shop.update({
      where: { id },
      data: {
        ...(terms.defaultRate !== undefined ? { defaultRate: terms.defaultRate } : {}),
        ...(terms.maxLimit !== undefined ? { maxLimit: terms.maxLimit } : {}),
        ...(terms.minTerm !== undefined ? { minTerm: terms.minTerm } : {}),
        ...(terms.maxTerm !== undefined ? { maxTerm: terms.maxTerm } : {})
      }
    });

    const setting = await tx.shopSetting.upsert({
      where: { shopId: id },
      update: {
        ...(terms.defaultRate !== undefined ? { defaultRate: terms.defaultRate } : {}),
        ...(terms.maxLimit !== undefined ? { maxLimit: terms.maxLimit } : {}),
        ...(graceDays !== undefined ? { graceDays } : {}),
        ...(autoReminders !== undefined ? { autoReminders } : {}),
        ...(smsAlerts !== undefined ? { smsAlerts } : {}),
        ...(emailReceipts !== undefined ? { emailReceipts } : {})
      },
      create: {
        shopId: id,
        defaultRate: terms.defaultRate ?? shop.defaultRate,
        maxLimit: terms.maxLimit ?? shop.maxLimit,
        graceDays: graceDays ?? 3,
        autoReminders: autoReminders ?? true,
        smsAlerts: smsAlerts ?? false,
        emailReceipts: emailReceipts ?? true
      }
    });

    return { shop: s, setting };
  });

  await audit({
    actorId: req.auth!.user.id,
    actorName: req.auth!.user.name,
    actorRole: req.auth!.user.role,
    action: "Updated shop settings",
    detail: `Credit terms and preferences for "${shop.name}" were updated.`,
    type: "SETTINGS",
    shopId: id
  });

  return {
    terms: {
      defaultRate: money(updated.shop.defaultRate),
      maxLimit: money(updated.shop.maxLimit),
      minTerm: updated.shop.minTerm,
      maxTerm: updated.shop.maxTerm
    },
    prefs: {
      graceDays: updated.setting.graceDays,
      autoReminders: updated.setting.autoReminders,
      smsAlerts: updated.setting.smsAlerts,
      emailReceipts: updated.setting.emailReceipts
    }
  };
}

/* ---------------------------------------------------------------- dashboard */

function monthStart(): Date {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export async function dashboard(id: string, req: Request) {
  await assertMember(req, id);
  const shop = await findShop(id);
  const from = monthStart();

  const [
    customerCount,
    avgLimit,
    joinedThisMonth,
    withOpenCredit,
    pendingApplications,
    accounts,
    overdue,
    outstanding,
    collected,
    methods,
    recentApplications,
    activity
  ] = await Promise.all([
    prisma.customer.count({ where: { shopId: id } }),
    prisma.customer.aggregate({ where: { shopId: id }, _avg: { creditLimit: true } }),
    prisma.customer.count({ where: { shopId: id, joinedAt: { gte: from } } }),
    prisma.creditAccount.groupBy({
      by: ["customerId"],
      where: { shopId: id, balance: { gt: 0 } }
    }),
    prisma.creditApplication.count({ where: { shopId: id, status: "PENDING" } }),
    prisma.creditAccount.count({ where: { shopId: id, balance: { gt: 0 } } }),
    prisma.creditAccount.count({ where: { shopId: id, status: "OVERDUE" } }),
    prisma.creditAccount.aggregate({ where: { shopId: id, balance: { gt: 0 } }, _sum: { balance: true } }),
    prisma.payment.aggregate({ where: { shopId: id, paidAt: { gte: from } }, _sum: { amount: true } }),
    prisma.payment.groupBy({
      by: ["method"],
      where: { shopId: id, paidAt: { gte: from } },
      _sum: { amount: true }
    }),
    prisma.creditApplication.findMany({
      where: { shopId: id },
      orderBy: { createdAt: "desc" },
      take: 5,
      include: { customer: { select: { name: true } } }
    }),
    prisma.auditLog.findMany({
      where: { shopId: id },
      orderBy: { createdAt: "desc" },
      take: 8
    })
  ]);

  const methodTotals: Record<string, string> = { CASH: "0.00", MOBILE: "0.00", BANK: "0.00" };
  for (const m of methods) methodTotals[m.method] = money(m._sum.amount);

  return {
    shop: shopShape(shop),
    stats: {
      customers: customerCount,
      withOpenCredit: withOpenCredit.length,
      avgLimit: money(avgLimit._avg.creditLimit),
      joinedThisMonth,
      pendingApplications,
      activeAccounts: accounts,
      overdueAccounts: overdue,
      outstanding: money(outstanding._sum.balance),
      collectedThisMonth: money(collected._sum.amount)
    },
    paymentMethods: methodTotals,
    recentApplications: recentApplications.map((a) => ({
      ref: a.ref,
      type: a.type,
      amount: money(a.amount),
      status: a.status,
      createdAt: a.createdAt,
      customerName: a.customer.name
    })),
    activity: activity.map((l) => ({
      id: l.id,
      actorName: l.actorName,
      action: l.action,
      detail: l.detail,
      type: l.type,
      createdAt: l.createdAt
    }))
  };
}

/* -------------------------------------------------------------------- staff */

const DEFAULT_ATTENDANT_PERMISSIONS = {
  canIssueCredit: true,
  canRecordRepayment: true,
  canRegisterCustomer: true
};

function userShape(u: { id: string; name: string; email: string; phone: string | null; status: string; createdAt: Date }) {
  return { id: u.id, name: u.name, email: u.email, phone: u.phone, status: u.status, createdAt: u.createdAt };
}

export async function listStaff(id: string, req: Request) {
  await assertOwner(req, id);
  const shop = await findShop(id);

  const [owner, memberships] = await Promise.all([
    prisma.user.findUnique({
      where: { id: shop.ownerId },
      select: { id: true, name: true, email: true, phone: true, status: true, createdAt: true }
    }),
    prisma.shopMembership.findMany({
      where: { shopId: id, role: "ATTENDANT" },
      orderBy: { createdAt: "asc" },
      include: { user: { select: { id: true, name: true, email: true, phone: true, status: true, createdAt: true } } }
    })
  ]);

  return {
    owner: owner ? userShape(owner) : null,
    attendants: memberships.map((m) => ({
      ...userShape(m.user),
      membershipStatus: m.status,
      permissions: (m.permissions as Record<string, boolean> | null) ?? null,
      joinedAt: m.createdAt
    }))
  };
}

export async function addStaff(id: string, input: AddStaffInput, req: Request) {
  await assertOwner(req, id);
  const shop = await findShop(id);

  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) throw new HttpError(409, "An account with this email already exists.");

  // No email service in v1: when no password is supplied we generate a
  // temporary one and return it once so the owner can hand it over.
  const generated = !input.password;
  const plain = input.password ?? `Sc${randomToken(6)}`;
  const passwordHash = await hashPassword(plain);

  const permissions = { ...DEFAULT_ATTENDANT_PERMISSIONS, ...(input.permissions ?? {}) };

  const result = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: input.email,
        passwordHash,
        name: input.name,
        phone: input.phone || null,
        role: "ATTENDANT",
        status: "ACTIVE"
      }
    });
    await tx.shopMembership.create({
      data: { shopId: id, userId: user.id, role: "ATTENDANT", status: "ACTIVE", permissions }
    });
    await tx.auditLog.create({
      data: {
        actorId: req.auth!.user.id,
        actorName: req.auth!.user.name,
        actorRole: req.auth!.user.role,
        action: "Added attendant",
        detail: `${input.name} was invited to the "${shop.name}" credit desk.`,
        type: "USER",
        shopId: id
      }
    });
    await tx.notification.create({
      data: {
        audience: "SHOP",
        shopId: id,
        userId: user.id,
        title: "Attendant added",
        body: `${input.name} now has access to the "${shop.name}" credit desk.`,
        type: "INFO",
        icon: "fa-user-plus",
        href: "shop/attendants.html"
      }
    });
    return user;
  });

  return {
    user: userShape(result),
    permissions,
    ...(generated ? { tempPassword: plain } : {})
  };
}

export async function updateStaff(id: string, userId: string, input: UpdateStaffInput, req: Request) {
  await assertOwner(req, id);

  const membership = await prisma.shopMembership.findFirst({
    where: { shopId: id, userId, role: "ATTENDANT" }
  });
  if (!membership) throw new HttpError(404, "Attendant not found at this shop.");
  if (userId === req.auth!.user.id) {
    throw new HttpError(400, "You cannot change the status of your own account.");
  }

  const newStatus = input.status;
  const permissionsUpdate = input.permissions
    ? { ...((membership.permissions as Record<string, boolean> | null) ?? {}), ...input.permissions }
    : undefined;

  const updated = await prisma.$transaction(async (tx) => {
    const m = await tx.shopMembership.update({
      where: { id: membership.id },
      data: {
        ...(newStatus ? { status: newStatus } : {}),
        ...(permissionsUpdate ? { permissions: permissionsUpdate } : {})
      }
    });

    if (newStatus === "INACTIVE") {
      // Deactivate the login too, unless they belong to another live shop.
      const others = await tx.shopMembership.count({
        where: { userId, status: "ACTIVE", id: { not: membership.id } }
      });
      if (others === 0) {
        await tx.user.update({ where: { id: userId }, data: { status: "INACTIVE" } });
        await tx.session.deleteMany({ where: { userId } });
      }
    } else if (newStatus === "ACTIVE") {
      await tx.user.update({ where: { id: userId }, data: { status: "ACTIVE" } });
    }

    await tx.auditLog.create({
      data: {
        actorId: req.auth!.user.id,
        actorName: req.auth!.user.name,
        actorRole: req.auth!.user.role,
        action: newStatus === "INACTIVE" ? "Deactivated attendant" : "Updated attendant",
        detail: `Staff access was updated${newStatus ? ` (${newStatus.toLowerCase()})` : ""}.`,
        type: "USER",
        shopId: id
      }
    });
    return m;
  });

  return {
    userId,
    status: updated.status,
    permissions: (updated.permissions as Record<string, boolean> | null) ?? null
  };
}

export async function removeStaff(id: string, userId: string, req: Request) {
  await assertOwner(req, id);

  const membership = await prisma.shopMembership.findFirst({
    where: { shopId: id, userId, role: "ATTENDANT" }
  });
  if (!membership) throw new HttpError(404, "Attendant not found at this shop.");
  if (userId === req.auth!.user.id) {
    throw new HttpError(400, "You cannot remove your own membership.");
  }

  await prisma.$transaction(async (tx) => {
    await tx.shopMembership.delete({ where: { id: membership.id } });
    const others = await tx.shopMembership.count({ where: { userId, status: "ACTIVE" } });
    if (others === 0) {
      await tx.user.update({ where: { id: userId }, data: { status: "INACTIVE" } });
      await tx.session.deleteMany({ where: { userId } });
    }
    await tx.auditLog.create({
      data: {
        actorId: req.auth!.user.id,
        actorName: req.auth!.user.name,
        actorRole: req.auth!.user.role,
        action: "Removed attendant",
        detail: "Staff membership was removed from the credit desk.",
        type: "USER",
        shopId: id
      }
    });
  });

  return { ok: true as const };
}

/* ------------------------------------------------------------------- admin */

export async function adminList(query: ShopListQuery) {
  const where: Prisma.ShopWhereInput = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.q
      ? {
          OR: [
            { name: { contains: query.q, mode: "insensitive" } },
            { city: { contains: query.q, mode: "insensitive" } },
            { category: { contains: query.q, mode: "insensitive" } },
            { owner: { email: { contains: query.q, mode: "insensitive" } } }
          ]
        }
      : {})
  };

  const [items, total, statusCounts] = await Promise.all([
    prisma.shop.findMany({
      where,
      orderBy: sortMap[query.sort],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      include: {
        owner: { select: { id: true, name: true, email: true, phone: true } },
        _count: { select: { customers: true, memberships: true } }
      }
    }),
    prisma.shop.count({ where }),
    prisma.shop.groupBy({ by: ["status"], _count: true })
  ]);

  const counts: Record<ShopStatus, number> = { PENDING: 0, ACTIVE: 0, SUSPENDED: 0 };
  for (const c of statusCounts) counts[c.status] = c._count;

  return {
    items: items.map((s) => ({
      ...shopShape(s),
      owner: s.owner,
      counts: { customers: s._count.customers, staff: s._count.memberships }
    })),
    total,
    page: query.page,
    limit: query.limit,
    statusCounts: counts
  };
}

export async function adminDetail(id: string) {
  const shop = await findShop(id);

  const [owner, setting, counts, activity] = await Promise.all([
    prisma.user.findUnique({
      where: { id: shop.ownerId },
      select: { id: true, name: true, email: true, phone: true, status: true, createdAt: true }
    }),
    prisma.shopSetting.findUnique({ where: { shopId: id } }),
    Promise.all([
      prisma.customer.count({ where: { shopId: id } }),
      prisma.shopMembership.count({ where: { shopId: id, role: "ATTENDANT" } }),
      prisma.creditApplication.count({ where: { shopId: id } }),
      prisma.creditAccount.count({ where: { shopId: id } })
    ]),
    prisma.auditLog.findMany({ where: { shopId: id }, orderBy: { createdAt: "desc" }, take: 10 })
  ]);

  return {
    shop: shopShape(shop),
    owner,
    setting,
    counts: {
      customers: counts[0],
      attendants: counts[1],
      applications: counts[2],
      accounts: counts[3]
    },
    activity: activity.map((l) => ({
      id: l.id,
      actorName: l.actorName,
      action: l.action,
      detail: l.detail,
      type: l.type,
      createdAt: l.createdAt
    }))
  };
}

const TRANSITIONS: Record<ShopStatus, ShopStatus[]> = {
  PENDING: ["ACTIVE", "SUSPENDED"], // approve or reject
  ACTIVE: ["SUSPENDED"], // suspend
  SUSPENDED: ["ACTIVE"] // reactivate
};

export async function setStatus(id: string, input: SetShopStatusInput, req: Request) {
  const shop = await findShop(id);

  if (shop.status === input.status) {
    throw new HttpError(400, `Shop is already ${input.status.toLowerCase()}.`);
  }
  if (!TRANSITIONS[shop.status].includes(input.status)) {
    throw new HttpError(400, `Cannot change a ${shop.status.toLowerCase()} shop to ${input.status.toLowerCase()}.`);
  }

  const previous = shop.status;
  const updated = await prisma.shop.update({ where: { id }, data: { status: input.status } });

  const approved = input.status === "ACTIVE" && previous === "PENDING";
  const reactivated = input.status === "ACTIVE" && previous === "SUSPENDED";
  const suspended = input.status === "SUSPENDED";

  await audit({
    actorId: req.auth!.user.id,
    actorName: req.auth!.user.name,
    actorRole: req.auth!.user.role,
    action: suspended ? `Suspended shop ${shop.name}` : approved ? `Approved shop ${shop.name}` : `Reactivated shop ${shop.name}`,
    detail:
      input.reason ??
      (suspended
        ? "Suspended by platform administration."
        : "Reviewed and cleared by platform administration."),
    type: "SHOP",
    shopId: id
  });

  // Notify the owner (mirrors the frontend's setShopStatus flow).
  if (suspended || approved || reactivated) {
    await prisma.notification.create({
      data: {
        audience: "SHOP",
        shopId: id,
        userId: shop.ownerId,
        title: suspended ? "Shop suspended" : approved ? "Shop approved" : "Shop reactivated",
        body: suspended
          ? `${shop.name} has been suspended. ${input.reason || "Contact platform support for details."}`
          : approved
            ? `${shop.name} has been approved by the platform. The credit desk is open.`
            : `${shop.name} has been reactivated. The credit desk is open again.`,
        type: suspended ? "WARNING" : "SUCCESS",
        icon: suspended ? "fa-ban" : "fa-circle-check",
        href: suspended ? "shop/settings.html" : "shop/dashboard.html"
      }
    });
  }

  return { shop: shopShape(updated) };
}
