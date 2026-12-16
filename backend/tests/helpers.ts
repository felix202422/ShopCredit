/* Shared fixtures for the backend test suites. */
import { expect } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";
import { prisma } from "../src/config/prisma";
import { hashPassword } from "../src/lib/password";
import { SESSION_COOKIE } from "../src/middleware/auth";

export const app = createApp();

let seq = 0;
export const uniqEmail = () => `test${Date.now()}_${seq++}@shopcredit.co.tz`;

/** Wipes every table (children first) so each test starts from empty. */
export async function resetDb(): Promise<void> {
  await prisma.$transaction([
    prisma.contactMessage.deleteMany(),
    prisma.notification.deleteMany(),
    prisma.receipt.deleteMany(),
    prisma.paymentAllocation.deleteMany(),
    prisma.payment.deleteMany(),
    prisma.repaymentSchedule.deleteMany(),
    prisma.creditItem.deleteMany(),
    prisma.creditAccount.deleteMany(),
    prisma.creditApplicationItem.deleteMany(),
    prisma.creditApplication.deleteMany(),
    prisma.auditLog.deleteMany(),
    prisma.session.deleteMany(),
    prisma.shopSetting.deleteMany(),
    prisma.shopMembership.deleteMany(),
    prisma.customer.deleteMany(),
    prisma.shop.deleteMany(),
    prisma.user.deleteMany(),
    prisma.platformSetting.deleteMany()
  ]);
}

export async function makeUser(
  opts: {
    role?: "ADMIN" | "SHOP" | "ATTENDANT" | "CUSTOMER";
    status?: "ACTIVE" | "INACTIVE" | "SUSPENDED";
    email?: string;
    password?: string;
    name?: string;
  } = {}
) {
  return prisma.user.create({
    data: {
      email: opts.email ?? uniqEmail(),
      passwordHash: await hashPassword(opts.password ?? "shopcredit"),
      name: opts.name ?? "Test User",
      phone: "+255765011224",
      role: opts.role ?? "CUSTOMER",
      status: opts.status ?? "ACTIVE"
    }
  });
}

/** Logs in and returns the session cookie + CSRF token. */
export async function loginAs(email: string, password = "shopcredit") {
  const res = await request(app).post("/api/v1/auth/login").send({ email, password });
  expect(res.status).toBe(200);
  const cookie = (res.headers["set-cookie"] as string[]).find((c) =>
    c.startsWith(`${SESSION_COOKIE}=`)
  )!;
  return { cookie: cookie.split(";")[0], csrfToken: res.body.csrfToken as string, res };
}

/** Creates a shop (ACTIVE by default) plus the owner's membership. */
export async function makeShop(
  ownerId: string,
  overrides: Partial<{
    name: string;
    category: string;
    status: "PENDING" | "ACTIVE" | "SUSPENDED";
    city: string;
    phone: string;
    defaultRate: number;
    maxLimit: number;
    minTerm: number;
    maxTerm: number;
  }> = {},
  withMembership = true
) {
  const shop = await prisma.shop.create({
    data: {
      name: overrides.name ?? `Shop ${seq++}`,
      category: overrides.category ?? "Groceries & household",
      ownerId,
      phone: overrides.phone ?? "+255765000001",
      email: uniqEmail(),
      address: "1 Test Road",
      city: overrides.city ?? "Ilala, Dar es Salaam",
      status: overrides.status ?? "ACTIVE",
      defaultRate: overrides.defaultRate ?? 12,
      maxLimit: overrides.maxLimit ?? 5000,
      minTerm: overrides.minTerm ?? 1,
      maxTerm: overrides.maxTerm ?? 6
    }
  });
  if (withMembership) {
    await prisma.shopMembership.create({
      data: { shopId: shop.id, userId: ownerId, role: "SHOP", status: "ACTIVE" }
    });
    await prisma.shopSetting.upsert({
      where: { shopId: shop.id },
      update: {},
      create: { shopId: shop.id, defaultRate: shop.defaultRate, maxLimit: shop.maxLimit }
    });
  }
  return shop;
}

/** Adds a user to a shop as attendant with the given permission map. */
export async function makeAttendant(
  shopId: string,
  permissions: Record<string, boolean> = {
    canIssueCredit: true,
    canRecordRepayment: true,
    canRegisterCustomer: true
  },
  status: "ACTIVE" | "INACTIVE" = "ACTIVE"
) {
  const user = await makeUser({ role: "ATTENDANT", status: status === "INACTIVE" ? "INACTIVE" : "ACTIVE" });
  await prisma.shopMembership.create({
    data: { shopId, userId: user.id, role: "ATTENDANT", status, permissions }
  });
  return user;
}

export async function makeCustomer(
  shopId: string,
  overrides: Partial<{
    name: string;
    phone: string;
    email: string;
    occupation: string;
    creditLimit: number;
    status: "ACTIVE" | "INACTIVE";
  }> = {}
) {
  return prisma.customer.create({
    data: {
      shopId,
      name: overrides.name ?? `Customer ${seq++}`,
      phone: overrides.phone ?? `+255765${String(100000 + seq).slice(-6)}`,
      email: overrides.email ?? uniqEmail(),
      occupation: overrides.occupation ?? "Trader",
      creditLimit: overrides.creditLimit ?? 1000,
      status: overrides.status ?? "ACTIVE"
    }
  });
}
