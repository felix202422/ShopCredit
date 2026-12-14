import { Request } from "express";
import { Prisma, Customer } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { HttpError } from "../../middleware/errorHandler";
import { audit } from "../../lib/audit";
import { money, normalizePhone } from "../../lib/validation";
import { assertMember } from "../shops/shops.service";
import { CreateCustomerInput, CustomerListQuery, UpdateCustomerInput } from "./customers.schemas";

const DEFAULT_CREDIT_LIMIT = "1000.00"; // matches the frontend's default

function customerShape(c: Customer) {
  return {
    id: c.id,
    shopId: c.shopId,
    name: c.name,
    phone: c.phone,
    email: c.email,
    nationalId: c.nationalId,
    address: c.address,
    occupation: c.occupation,
    creditLimit: money(c.creditLimit),
    status: c.status,
    notes: c.notes,
    joinedAt: c.joinedAt,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    hasPortalLogin: c.userId !== null
  };
}

/**
 * Resolves which shop(s) the caller may read customers from.
 * ADMIN -> optional shopId filter (null = platform-wide);
 * SHOP/ATTENDANT -> the shop resolved by requireShopAccess, fail closed.
 * Returns null for platform-wide (admin) access.
 */
function resolveScope(req: Request, query: CustomerListQuery): string | null {
  const role = req.auth!.user.role;

  if (role === "ADMIN") return query.shopId ?? null;

  if (role === "CUSTOMER") {
    throw new HttpError(403, "Customer accounts do not have a credit-book view.");
  }

  if (!req.shopId) {
    throw new HttpError(403, "You are not linked to an active shop.");
  }
  if (query.shopId && query.shopId !== req.shopId) {
    throw new HttpError(403, "You do not have access to that shop.");
  }
  return req.shopId;
}

const sortMap: Record<CustomerListQuery["sort"], Prisma.CustomerOrderByWithRelationInput> = {
  newest: { joinedAt: "desc" },
  oldest: { joinedAt: "asc" },
  name: { name: "asc" },
  limit: { creditLimit: "desc" }
};

function monthStart(): Date {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export async function listCustomers(query: CustomerListQuery, req: Request) {
  const scopeShopId = resolveScope(req, query);
  const scope: Prisma.CustomerWhereInput = scopeShopId ? { shopId: scopeShopId } : {};
  const accountScope: Prisma.CreditAccountWhereInput = scopeShopId ? { shopId: scopeShopId } : {};
  const where: Prisma.CustomerWhereInput = {
    ...scope,
    ...(query.status ? { status: query.status } : {}),
    ...(query.q
      ? {
          OR: [
            { name: { contains: query.q, mode: "insensitive" } },
            { phone: { contains: query.q } },
            { email: { contains: query.q, mode: "insensitive" } },
            { occupation: { contains: query.q, mode: "insensitive" } },
            { address: { contains: query.q, mode: "insensitive" } }
          ]
        }
      : {})
  };

  const [items, total, withOpenCredit, avgLimit, joinedThisMonth] = await Promise.all([
    prisma.customer.findMany({
      where,
      orderBy: sortMap[query.sort],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      include: { shop: { select: { id: true, name: true } } }
    }),
    prisma.customer.count({ where }),
    prisma.creditAccount.groupBy({
      by: ["customerId"],
      where: { ...accountScope, balance: { gt: 0 } }
    }),
    prisma.customer.aggregate({ where: scope, _avg: { creditLimit: true } }),
    prisma.customer.count({ where: { ...scope, joinedAt: { gte: monthStart() } } })
  ]);

  return {
    items: items.map((c) => ({ ...customerShape(c), shopName: c.shop.name })),
    total,
    page: query.page,
    limit: query.limit,
    stats: {
      total,
      withOpenCredit: withOpenCredit.length,
      avgLimit: money(avgLimit._avg.creditLimit),
      joinedThisMonth
    }
  };
}

async function loadScoped(id: string, req: Request): Promise<Customer> {
  const customer = await prisma.customer.findUnique({ where: { id } });
  if (!customer) throw new HttpError(404, "Customer not found.");
  await assertMember(req, customer.shopId); // 403s across tenants
  return customer;
}

export async function getCustomer(id: string, req: Request) {
  const customer = await loadScoped(id, req);

  const [shop, openAccounts, outstanding, applications, payments] = await Promise.all([
    prisma.shop.findUnique({ where: { id: customer.shopId }, select: { id: true, name: true } }),
    prisma.creditAccount.count({ where: { customerId: id, balance: { gt: 0 } } }),
    prisma.creditAccount.aggregate({ where: { customerId: id, balance: { gt: 0 } }, _sum: { balance: true } }),
    prisma.creditApplication.count({ where: { customerId: id } }),
    prisma.payment.count({ where: { customerId: id } })
  ]);

  return {
    customer: customerShape(customer),
    shop,
    stats: {
      openAccounts,
      outstanding: money(outstanding._sum.balance),
      applications,
      payments
    }
  };
}

export async function createCustomer(input: CreateCustomerInput, req: Request) {
  const role = req.auth!.user.role;

  let shopId: string;
  if (role === "ADMIN") {
    if (!input.shopId) throw new HttpError(400, "Choose the shop this customer belongs to.");
    const shop = await prisma.shop.findUnique({ where: { id: input.shopId } });
    if (!shop) throw new HttpError(404, "Shop not found.");
    shopId = input.shopId;
  } else {
    if (!req.shopId) throw new HttpError(403, "You are not linked to an active shop.");
    shopId = req.shopId;
  }

  // Duplicate phone within the SAME shop only (digits compared, formatting ignored).
  const existing = await prisma.customer.findMany({ where: { shopId }, select: { phone: true } });
  const dup = existing.find((c) => normalizePhone(c.phone) === normalizePhone(input.phone));
  if (dup) {
    throw new HttpError(409, "A customer with this phone number already exists at your shop.");
  }

  const portalUser = input.email
    ? await prisma.user.findUnique({
        where: { email: input.email.toLowerCase() },
        select: { id: true, role: true, customerProfile: { select: { id: true } } }
      })
    : null;
  if (portalUser?.role === "CUSTOMER" && portalUser.customerProfile) {
    throw new HttpError(409, "This portal account is already linked to a customer record.");
  }

  const customer = await prisma.customer.create({
    data: {
      shopId,
      ...(portalUser?.role === "CUSTOMER" ? { userId: portalUser.id } : {}),
      name: input.name,
      phone: input.phone,
      email: input.email || null,
      nationalId: input.nationalId || null,
      address: input.address || null,
      occupation: input.occupation || null,
      creditLimit: input.creditLimit ?? DEFAULT_CREDIT_LIMIT,
      notes: input.notes || null
    }
  });

  await audit({
    actorId: req.auth!.user.id,
    actorName: req.auth!.user.name,
    actorRole: req.auth!.user.role,
    action: "Added customer",
    detail: `${customer.name} was registered at the credit desk.`,
    type: "CUSTOMER",
    shopId
  });

  return { customer: customerShape(customer) };
}

export async function updateCustomer(id: string, input: UpdateCustomerInput, req: Request) {
  const customer = await loadScoped(id, req);

  if (input.phone) {
    const siblings = await prisma.customer.findMany({
      where: { shopId: customer.shopId, id: { not: id } },
      select: { phone: true }
    });
    if (siblings.some((c) => normalizePhone(c.phone) === normalizePhone(input.phone!))) {
      throw new HttpError(409, "A customer with this phone number already exists at your shop.");
    }
  }

  const data: Prisma.CustomerUpdateInput = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.phone !== undefined) data.phone = input.phone;
  if (input.email !== undefined) data.email = input.email || null;
  if (input.nationalId !== undefined) data.nationalId = input.nationalId || null;
  if (input.address !== undefined) data.address = input.address || null;
  if (input.occupation !== undefined) data.occupation = input.occupation || null;
  if (input.creditLimit !== undefined) data.creditLimit = input.creditLimit;
  if (input.status !== undefined) data.status = input.status;
  if (input.notes !== undefined) data.notes = input.notes || null;

  const updated = await prisma.customer.update({ where: { id }, data });

  await audit({
    actorId: req.auth!.user.id,
    actorName: req.auth!.user.name,
    actorRole: req.auth!.user.role,
    action: "Updated customer",
    detail: `${updated.name}'s record was updated.`,
    type: "CUSTOMER",
    shopId: customer.shopId
  });

  return { customer: customerShape(updated) };
}
