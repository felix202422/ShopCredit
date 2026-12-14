import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { prisma } from "../src/config/prisma";
import { app, loginAs, makeCustomer, makeShop, makeUser, resetDb } from "./helpers";

beforeEach(resetDb);

async function scenario() {
  const owner = await makeUser({ role: "SHOP", name: "Shop Owner" });
  const admin = await makeUser({ role: "ADMIN", name: "Platform Admin" });
  const customerUser = await makeUser({ role: "CUSTOMER", name: "Portal Customer" });
  const foreignOwner = await makeUser({ role: "SHOP", name: "Other Owner" });
  const shop = await makeShop(owner.id, { name: "Phase Six Shop" });
  const foreignShop = await makeShop(foreignOwner.id, { name: "Other Shop" });
  const customer = await makeCustomer(shop.id, { name: "Test Customer" });
  await prisma.customer.update({ where: { id: customer.id }, data: { userId: customerUser.id } });

  const startDate = new Date(Date.now() - 10 * 86_400_000);
  const firstDue = new Date();
  firstDue.setMonth(firstDue.getMonth() + 1);
  const finalDue = new Date(firstDue);
  finalDue.setMonth(finalDue.getMonth() + 1);
  const application = await prisma.creditApplication.create({
    data: {
      ref: "APP-9001",
      shopId: shop.id,
      customerId: customer.id,
      type: "CASH",
      amount: "100.00",
      termMonths: 2,
      interestRate: "10.00",
      status: "DISBURSED",
      issuedAt: startDate,
      dueDate: finalDue
    }
  });
  const account = await prisma.creditAccount.create({
    data: {
      ref: "ACC-9001",
      applicationId: application.id,
      shopId: shop.id,
      customerId: customer.id,
      type: "CASH",
      principal: "100.00",
      interestRate: "10.00",
      termMonths: 2,
      totalPayable: "110.00",
      amountPaid: "0.00",
      balance: "110.00",
      startDate,
      dueDate: finalDue,
      nextDueDate: firstDue,
      status: "ACTIVE",
      schedule: {
        create: [
          { installment: 1, dueDate: firstDue, amountDue: "55.00" },
          { installment: 2, dueDate: finalDue, amountDue: "55.00" }
        ]
      }
    }
  });
  const ownerSession = await loginAs(owner.email);
  const customerSession = await loginAs(customerUser.email);
  const adminSession = await loginAs(admin.email);
  const foreignSession = await loginAs(foreignOwner.email);
  return {
    owner,
    admin,
    customerUser,
    foreignShop,
    shop,
    customer,
    account,
    ownerSession,
    customerSession,
    adminSession,
    foreignSession
  };
}

async function recordPayment(s: Awaited<ReturnType<typeof scenario>>, key = "phase6-payment-001") {
  return request(app)
    .post(`/api/v1/accounts/${s.account.id}/payments`)
    .set("Cookie", s.ownerSession.cookie)
    .set("X-CSRF-Token", s.ownerSession.csrfToken)
    .send({ amount: 25, method: "cash", idempotencyKey: key });
}

describe("Phase 6 receipts and notifications", () => {
  it("issues a receipt atomically with a payment and scopes receipt access", async () => {
    const s = await scenario();
    const payment = await recordPayment(s);

    expect(payment.status).toBe(201);
    expect(payment.body.payment).toMatchObject({
      ref: "PAY-6001",
      receiptRef: "RCT-7001",
      amount: "25.00"
    });

    const shopReceipts = await request(app)
      .get("/api/v1/receipts")
      .set("Cookie", s.ownerSession.cookie);
    expect(shopReceipts.body).toMatchObject({
      total: 1,
      stats: { count: 1, amount: "25.00", settled: 0 }
    });
    const receipt = shopReceipts.body.items[0];
    expect(receipt).toMatchObject({
      ref: "RCT-7001",
      paymentRef: "PAY-6001",
      accountRef: "ACC-9001",
      customerName: "Test Customer",
      balanceAfter: "85.00"
    });

    const customerReceipts = await request(app)
      .get("/api/v1/receipts")
      .set("Cookie", s.customerSession.cookie);
    expect(customerReceipts.body.items.map((row: { id: string }) => row.id)).toEqual([receipt.id]);

    await request(app)
      .get(`/api/v1/receipts/${receipt.id}`)
      .set("Cookie", s.foreignSession.cookie)
      .expect(403);

    const customerNotifications = await request(app)
      .get("/api/v1/notifications")
      .set("Cookie", s.customerSession.cookie);
    expect(customerNotifications.body.items.map((row: { title: string }) => row.title).sort()).toEqual([
      "Payment received",
      "Receipt ready"
    ]);

    const shopNotifications = await request(app)
      .get("/api/v1/notifications")
      .set("Cookie", s.ownerSession.cookie);
    expect(shopNotifications.body.items.map((row: { title: string }) => row.title)).toEqual([
      "Repayment received"
    ]);
  });

  it("does not issue duplicate receipts or duplicate notifications on payment replay", async () => {
    const s = await scenario();
    const first = await recordPayment(s);
    const replay = await recordPayment(s);

    expect(first.body.payment.receiptId).toBeTruthy();
    expect(replay.status).toBe(200);
    expect(replay.body.payment.receiptId).toBe(first.body.payment.receiptId);
    expect(await prisma.receipt.count()).toBe(1);
    expect(await prisma.notification.count()).toBe(3);
  });

  it("requires CSRF and only marks the caller's notifications as read", async () => {
    const s = await scenario();
    await recordPayment(s);
    const customerNotifications = await request(app)
      .get("/api/v1/notifications")
      .set("Cookie", s.customerSession.cookie);
    const paymentNotice = customerNotifications.body.items.find(
      (row: { title: string }) => row.title === "Payment received"
    );

    await request(app)
      .patch(`/api/v1/notifications/${paymentNotice.id}/read`)
      .set("Cookie", s.customerSession.cookie)
      .expect(403);
    await request(app)
      .post("/api/v1/notifications/read-all")
      .set("Cookie", s.customerSession.cookie)
      .set("X-CSRF-Token", s.customerSession.csrfToken)
      .expect(200, { updated: 2 });

    const unread = await request(app)
      .get("/api/v1/notifications?unreadOnly=true")
      .set("Cookie", s.customerSession.cookie);
    expect(unread.body).toMatchObject({ total: 0, unreadCount: 0 });

    await request(app)
      .patch(`/api/v1/notifications/${paymentNotice.id}/read`)
      .set("Cookie", s.ownerSession.cookie)
      .set("X-CSRF-Token", s.ownerSession.csrfToken)
      .expect(404);
  });
});

describe("Phase 6 dashboard and report endpoints", () => {
  it("returns shop-scoped summary, monthly trends and aging buckets", async () => {
    const s = await scenario();
    await recordPayment(s);

    const dashboard = await request(app)
      .get("/api/v1/reports/dashboard")
      .set("Cookie", s.ownerSession.cookie);
    expect(dashboard.status).toBe(200);
    expect(dashboard.body).toMatchObject({
      role: "SHOP",
      shopId: s.shop.id,
      stats: {
        accounts: 1,
        openAccounts: 1,
        outstanding: "85.00",
        collectedTotal: "25.00",
        collectedMonth: "25.00",
        customers: 1
      }
    });
    expect(dashboard.body.monthly).toHaveLength(6);
    expect(dashboard.body.aging[0]).toMatchObject({ label: "Current", value: "85.00" });

    const monthly = await request(app)
      .get("/api/v1/reports/monthly?months=1")
      .set("Cookie", s.ownerSession.cookie);
    expect(monthly.body).toMatchObject({
      months: 1,
      items: [{ collected: "25.00", payments: 1 }]
    });

    const aging = await request(app)
      .get("/api/v1/reports/aging")
      .set("Cookie", s.ownerSession.cookie);
    expect(aging.body.items[0].value).toBe("85.00");
  });

  it("returns customer payment trends and admin-only platform reports", async () => {
    const s = await scenario();
    await recordPayment(s);

    const customerDashboard = await request(app)
      .get("/api/v1/reports/dashboard?months=1")
      .set("Cookie", s.customerSession.cookie);
    expect(customerDashboard.body).toMatchObject({
      role: "CUSTOMER",
      stats: { totalBorrowed: "100.00", outstanding: "85.00", repaid: "25.00" },
      monthly: [{ total: "25.00", payments: 1 }],
      aging: []
    });

    await request(app)
      .get("/api/v1/reports/shops")
      .set("Cookie", s.ownerSession.cookie)
      .expect(403);

    const platform = await request(app)
      .get("/api/v1/reports/shops")
      .set("Cookie", s.adminSession.cookie);
    expect(platform.status).toBe(200);
    expect(platform.body.items).toHaveLength(2);
    expect(platform.body.items[0]).toMatchObject({
      shopId: s.shop.id,
      accounts: 1,
      outstanding: "85.00",
      collectedTotal: "25.00"
    });
  });
});
