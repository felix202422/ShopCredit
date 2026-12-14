/* ---------------------------------------------------------------------------
   Phase 5 - credit accounts & repayments: issuing approved applications into
   accounts with schedules, scoped account listing/detail, repayment recording
   (allocation + schedule settlement), and the shop-wide payments ledger.
   Tenant isolation and permission gates are asserted throughout.
   --------------------------------------------------------------------------- */
import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { prisma } from "../src/config/prisma";
import { app, loginAs, makeAttendant, makeCustomer, makeShop, makeUser, resetDb } from "./helpers";

beforeEach(resetDb);

async function scenario() {
  const ownerA = await makeUser({ role: "SHOP", name: "Owner A" });
  const ownerB = await makeUser({ role: "SHOP", name: "Owner B" });
  const admin = await makeUser({ role: "ADMIN", name: "Admin" });
  const shopA = await makeShop(ownerA.id, { name: "Alpha Store" }); // rate 12, max 5000, 1..6
  const shopB = await makeShop(ownerB.id, { name: "Beta Store" });
  const cA1 = await makeCustomer(shopA.id, { name: "Alice Mrema", phone: "+255765111222" });
  const cA2 = await makeCustomer(shopA.id, { name: "Anna Mrema", phone: "+255765333444" });
  const cB1 = await makeCustomer(shopB.id, { name: "Bob Shira", phone: "+255765555666" });
  const portal = await makeUser({ role: "CUSTOMER", name: "Alice Portal" });
  await prisma.customer.update({ where: { id: cA1.id }, data: { userId: portal.id } });
  return { ownerA, ownerB, admin, shopA, shopB, cA1, cA2, cB1, portal };
}

const goodsBody = (customerId: string) => ({
  customerId,
  type: "goods",
  items: [
    { name: "Rice 25kg", qty: 2, unitPrice: 72 },
    { name: "Cooking oil 5L", qty: 1, unitPrice: 30 }
  ],
  termMonths: 3, // principal 174.00, interest 5.22, total 179.22, monthly 59.74
  purpose: "Monthly restock"
});

const cashBody = (customerId: string, amount = 800, termMonths = 2) => ({
  customerId,
  type: "cash",
  amount, // principal 800.00, interest 16.00, total 816.00, monthly 408.00
  termMonths,
  purpose: "School fees"
});

/** Submits + approves an application as ownerA; returns its id and session. */
async function approvedApp(
  s: Awaited<ReturnType<typeof scenario>>,
  body: ReturnType<typeof goodsBody> | ReturnType<typeof cashBody> = goodsBody(s.cA1.id)
) {
  const { cookie, csrfToken } = await loginAs(s.ownerA.email);
  const submitted = await request(app)
    .post("/api/v1/applications")
    .set("Cookie", cookie)
    .set("X-CSRF-Token", csrfToken)
    .set("X-Shop-Id", s.shopA.id)
    .send(body);
  expect(submitted.status).toBe(201);
  const id = submitted.body.application.id;
  const approved = await request(app)
    .post(`/api/v1/applications/${id}/approve`)
    .set("Cookie", cookie)
    .set("X-CSRF-Token", csrfToken)
    .send({});
  expect(approved.status).toBe(200);
  return { id, ref: submitted.body.application.ref, cookie, csrfToken };
}

async function issue(
  s: Awaited<ReturnType<typeof scenario>>,
  body?: ReturnType<typeof goodsBody> | ReturnType<typeof cashBody>
) {
  const pending = await approvedApp(s, body);
  const res = await request(app)
    .post(`/api/v1/applications/${pending.id}/issue`)
    .set("Cookie", pending.cookie)
    .set("X-CSRF-Token", pending.csrfToken)
    .set("X-Shop-Id", s.shopA.id)
    .send({});
  expect(res.status).toBe(201);
  return { ...pending, account: res.body.account, accountId: res.body.account.id as string };
}

const pay = (
  cookie: string,
  csrfToken: string,
  accountId: string,
  body: Record<string, unknown>
) =>
  request(app)
    .post(`/api/v1/accounts/${accountId}/payments`)
    .set("Cookie", cookie)
    .set("X-CSRF-Token", csrfToken)
    .set("X-Shop-Id", "") // shop resolved from the account via scope check
    .send(body);

/* ------------------------------------------------------------------ issue */

describe("POST /applications/:id/issue", () => {
  it("opens a credit account with flat interest, schedule, items and audit", async () => {
    const s = await scenario();
    const pending = await approvedApp(s);
    const ref = pending.ref;

    const res = await request(app)
      .post(`/api/v1/applications/${pending.id}/issue`)
      .set("Cookie", pending.cookie)
      .set("X-CSRF-Token", pending.csrfToken)
      .set("X-Shop-Id", s.shopA.id)
      .send({ note: "Goods collected at the counter" });

    expect(res.status).toBe(201);
    const a = res.body.account;
    expect(a.ref).toBe("ACC-3041"); // base from the frontend's first account
    expect(a.principal).toBe("174.00");
    expect(a.interestRate).toBe("12.00");
    expect(a.totalPayable).toBe("179.22"); // 174 + 174*12%*3/12
    expect(a.balance).toBe("179.22");
    expect(a.amountPaid).toBe("0.00");
    expect(a.status).toBe("ACTIVE");
    expect(a.nextDueDate).not.toBeNull();
    expect(a.items).toHaveLength(2);
    expect(a.items[0]).toMatchObject({ name: "Rice 25kg", qty: 2, unitPrice: "72.00" });
    expect(a.customerName).toBe("Alice Mrema");
    expect(a.shopName).toBe("Alpha Store");
    expect(a.issuedByName).toBe("Owner A");
    expect(a.applicationRef).toBe(ref);
    expect(a.purpose).toBe("Monthly restock");
    expect(a.notes).toBe("Goods collected at the counter");

    // Application transitions to DISBURSED with aligned dates.
    expect(res.body.application.status).toBe("DISBURSED");
    expect(res.body.application.issuedAt).not.toBeNull();
    expect(res.body.application.dueDate).toBe(a.dueDate);

    // Audit + customer notification.
    const log = await prisma.auditLog.findFirst({ where: { action: { contains: "Issued credit" } } });
    expect(log).not.toBeNull();
    expect(log!.type).toBe("ACCOUNT");
    expect(log!.detail).toContain("Alice Mrema");

    const notif = await prisma.notification.findFirst({
      where: { customerId: s.cA1.id, title: "Goods credit issued" }
    });
    expect(notif).not.toBeNull();
    expect(notif!.type).toBe("SUCCESS");
    expect(notif!.icon).toBe("fa-truck-fast");
    expect(notif!.body).toContain("179.22");
    expect(notif!.href).toContain(`credit-details.html?id=${a.id}`);
  });

  it("builds a schedule whose installments sum to the total payable", async () => {
    const s = await scenario();
    await issue(s); // goods: 179.22 / 3 = 59.74 exactly

    const detail = await request(app)
      .get(`/api/v1/accounts/${(await prisma.creditAccount.findFirst())!.id}`)
      .set("Cookie", (await loginAs(s.ownerA.email)).cookie);
    expect(detail.status).toBe(200);
    const rows = detail.body.schedule;
    expect(rows).toHaveLength(3);
    expect(rows.map((r: { installment: number }) => r.installment)).toEqual([1, 2, 3]);
    expect(rows.map((r: { amountDue: string }) => r.amountDue)).toEqual(["59.74", "59.74", "59.74"]);
    const sum = rows.reduce((t: number, r: { amountDue: string }) => t + Math.round(Number(r.amountDue) * 100), 0);
    expect(sum).toBe(17922);
    expect(rows.every((r: { status: string }) => r.status === "PENDING")).toBe(true);
    expect(rows.every((r: { amountPaid: string }) => r.amountPaid === "0.00")).toBe(true);
    expect(detail.body.payments).toHaveLength(0);
    expect(detail.body.account.dueDate).not.toBeNull();
  });

  it("issues cash loans and increments account refs", async () => {
    const s = await scenario();
    const first = await issue(s); // goods -> ACC-3041
    const second = await issue(s, cashBody(s.cA2.id));

    expect(first.account.ref).toBe("ACC-3041");
    expect(second.account.ref).toBe("ACC-3042");
    expect(second.account.principal).toBe("800.00");
    expect(second.account.totalPayable).toBe("816.00"); // 800 + 800*12%*2/12
    expect(second.account.items).toHaveLength(0);
    expect(second.account.type).toBe("CASH");
    expect(second.account.customerName).toBe("Anna Mrema");
  });

  it("refuses pending, already-issued and cross-tenant applications", async () => {
    const s = await scenario();
    const pending = await approvedApp(s);

    // A still-pending application cannot be issued.
    const other = await approvedApp(s, cashBody(s.cA2.id, 400));
    const stillPending = await prisma.creditApplication.update({
      where: { id: other.id },
      data: { status: "PENDING" },
      select: { id: true }
    });
    const badStatus = await request(app)
      .post(`/api/v1/applications/${stillPending.id}/issue`)
      .set("Cookie", pending.cookie)
      .set("X-CSRF-Token", pending.csrfToken)
      .send({});
    expect(badStatus.status).toBe(400);
    expect(badStatus.body.error.message).toMatch(/only approved/i);

    // Issued once -> cannot issue again.
    await request(app)
      .post(`/api/v1/applications/${pending.id}/issue`)
      .set("Cookie", pending.cookie)
      .set("X-CSRF-Token", pending.csrfToken)
      .send({})
      .expect(201);
    const again = await request(app)
      .post(`/api/v1/applications/${pending.id}/issue`)
      .set("Cookie", pending.cookie)
      .set("X-CSRF-Token", pending.csrfToken)
      .send({});
    expect(again.status).toBe(400);

    // Another owner gets 403 - and scope beats body validation.
    const { cookie: bCookie, csrfToken: bCsrf } = await loginAs(s.ownerB.email);
    const cross = await request(app)
      .post(`/api/v1/applications/${pending.id}/issue`)
      .set("Cookie", bCookie)
      .set("X-CSRF-Token", bCsrf)
      .send({ note: "x".repeat(200) }); // invalid body, but scope must win
    expect(cross.status).toBe(403);

    expect(await prisma.creditAccount.count()).toBe(1);
  });

  it("keeps issuance behind permissions: attendants gated, customers blocked", async () => {
    const s = await scenario();
    const pending = await approvedApp(s);

    const cant = await makeAttendant(s.shopA.id, {
      canIssueCredit: false,
      canRecordRepayment: true,
      canRegisterCustomer: true
    });
    const { cookie: cCookie, csrfToken: cCsrf } = await loginAs(cant.email);
    const denied = await request(app)
      .post(`/api/v1/applications/${pending.id}/issue`)
      .set("Cookie", cCookie)
      .set("X-CSRF-Token", cCsrf)
      .send({});
    expect(denied.status).toBe(403);

    const can = await makeAttendant(s.shopA.id);
    const { cookie: aCookie, csrfToken: aCsrf } = await loginAs(can.email);
    const allowed = await request(app)
      .post(`/api/v1/applications/${pending.id}/issue`)
      .set("Cookie", aCookie)
      .set("X-CSRF-Token", aCsrf)
      .send({});
    expect(allowed.status).toBe(201);
    expect(allowed.body.account.issuedByName).toBe(can.name);

    // Customer portal logins never pass the permission gate.
    const { cookie: pCookie, csrfToken: pCsrf } = await loginAs(s.portal.email);
    const byCustomer = await request(app)
      .post(`/api/v1/applications/${(await approvedApp(s, cashBody(s.cA2.id, 300))).id}/issue`)
      .set("Cookie", pCookie)
      .set("X-CSRF-Token", pCsrf)
      .send({});
    expect(byCustomer.status).toBe(403);
  });

  it("requires CSRF and auth", async () => {
    const s = await scenario();
    const pending = await approvedApp(s);

    await request(app)
      .post(`/api/v1/applications/${pending.id}/issue`)
      .set("Cookie", pending.cookie)
      .send({})
      .expect(403);

    await request(app).post(`/api/v1/applications/${pending.id}/issue`).send({}).expect(401);
  });
});

/* ------------------------------------------------------------ account list */

describe("GET /accounts", () => {
  async function withAccounts() {
    const s = await scenario();
    const mine = await issue(s); // shopA / Alice
    const { cookie: bCookie, csrfToken: bCsrf } = await loginAs(s.ownerB.email);
    const submittedB = await request(app)
      .post("/api/v1/applications")
      .set("Cookie", bCookie)
      .set("X-CSRF-Token", bCsrf)
      .set("X-Shop-Id", s.shopB.id)
      .send(cashBody(s.cB1.id));
    const idB = submittedB.body.application.id;
    await request(app)
      .post(`/api/v1/applications/${idB}/approve`)
      .set("Cookie", bCookie)
      .set("X-CSRF-Token", bCsrf)
      .send({});
    await request(app)
      .post(`/api/v1/applications/${idB}/issue`)
      .set("Cookie", bCookie)
      .set("X-CSRF-Token", bCsrf)
      .set("X-Shop-Id", s.shopB.id)
      .send({});
    return { ...s, accountId: mine.accountId };
  }

  it("scopes shop staff to their own shop with status counts", async () => {
    const s = await withAccounts();
    const { cookie } = await loginAs(s.ownerA.email);
    const res = await request(app).get("/api/v1/accounts").set("Cookie", cookie).set("X-Shop-Id", s.shopA.id);

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1); // never shopB's account
    expect(res.body.statusCounts).toEqual({
      ACTIVE: 1,
      PARTIALLY_PAID: 0,
      PAID: 0,
      OVERDUE: 0,
      CANCELLED: 0
    });
    expect(res.body.items[0].customerName).toBe("Alice Mrema");
    expect(res.body.items[0].balance).toBe("179.22");
  });

  it("gives customers their own accounts and admins the platform view", async () => {
    const s = await withAccounts();

    const { cookie: pCookie } = await loginAs(s.portal.email);
    const mine = await request(app).get("/api/v1/accounts").set("Cookie", pCookie);
    expect(mine.status).toBe(200);
    expect(mine.body.total).toBe(1);
    expect(mine.body.items[0].customerName).toBe("Alice Mrema");

    const { cookie: aCookie } = await loginAs(s.admin.email);
    const all = await request(app).get("/api/v1/accounts").set("Cookie", aCookie);
    expect(all.body.total).toBe(2);

    const { cookie: oCookie } = await loginAs(s.ownerA.email);
    const denied = await request(app)
      .get("/api/v1/accounts")
      .query({ shopId: s.shopB.id })
      .set("Cookie", oCookie)
      .set("X-Shop-Id", s.shopA.id);
    expect(denied.status).toBe(403);
  });

  it("filters by status, type and search text, and paginates", async () => {
    const s = await withAccounts();
    const { cookie } = await loginAs(s.ownerA.email);
    const list = (query: Record<string, string | number>) =>
      request(app).get("/api/v1/accounts").set("Cookie", cookie).set("X-Shop-Id", s.shopA.id).query(query);

    expect((await list({ status: "active" })).body.total).toBe(1); // lowercase accepted
    expect((await list({ status: "PAID" })).body.total).toBe(0);
    expect((await list({ type: "GOODS" })).body.total).toBe(1);
    expect((await list({ type: "cash" })).body.total).toBe(0);
    expect((await list({ q: "Alice" })).body.total).toBe(1);
    expect((await list({ q: "ACC-" })).body.total).toBe(1);
    expect((await list({ q: "restock" })).body.total).toBe(1); // purpose search
    expect((await list({ limit: 1, page: 2 })).body.items).toHaveLength(0);

    await request(app).get("/api/v1/accounts").expect(401);
  });

  it("marks accounts overdue once the next installment passes", async () => {
    const s = await withAccounts();
    await prisma.creditAccount.update({
      where: { id: s.accountId },
      data: { nextDueDate: new Date(Date.now() - 86_400_000) }
    });
    const { cookie } = await loginAs(s.ownerA.email);
    const res = await request(app).get("/api/v1/accounts").set("Cookie", cookie).set("X-Shop-Id", s.shopA.id);
    expect(res.body.items[0].status).toBe("OVERDUE");
    expect(res.body.statusCounts.OVERDUE).toBe(1);
  });
});

/* ----------------------------------------------------------- account detail */

describe("GET /accounts/:id", () => {
  it("returns full detail: schedule, items, purpose and issuer", async () => {
    const s = await scenario();
    const issued = await issue(s);
    const { cookie } = await loginAs(s.ownerA.email);

    const res = await request(app).get(`/api/v1/accounts/${issued.accountId}`).set("Cookie", cookie);
    expect(res.status).toBe(200);
    expect(res.body.account.ref).toBe("ACC-3041");
    expect(res.body.account.applicationRef).toBe(issued.ref);
    expect(res.body.schedule).toHaveLength(3);
    expect(res.body.payments).toHaveLength(0);
    expect(res.body.account.items).toHaveLength(2);
  });

  it("403s across tenants and foreign customers, 401s anonymous, 404s unknown", async () => {
    const s = await scenario();
    const issued = await issue(s);

    const { cookie: bCookie } = await loginAs(s.ownerB.email);
    await request(app).get(`/api/v1/accounts/${issued.accountId}`).set("Cookie", bCookie).expect(403);

    const stranger = await makeUser({ role: "CUSTOMER" });
    await prisma.customer.update({ where: { id: s.cB1.id }, data: { userId: stranger.id } });
    const { cookie: sCookie } = await loginAs(stranger.email);
    await request(app).get(`/api/v1/accounts/${issued.accountId}`).set("Cookie", sCookie).expect(403);

    const { cookie: pCookie } = await loginAs(s.portal.email);
    await request(app).get(`/api/v1/accounts/${issued.accountId}`).set("Cookie", pCookie).expect(200); // own

    await request(app).get(`/api/v1/accounts/${issued.accountId}`).expect(401);
    await request(app).get("/api/v1/accounts/acct_nope").set("Cookie", pCookie).expect(404);
  });
});

/* --------------------------------------------------------------- repayments */

describe("POST /accounts/:id/payments", () => {
  it("records a partial payment with pro-rata allocation and schedule settlement", async () => {
    const s = await scenario();
    const issued = await issue(s); // balance 179.22, installment 1 = 59.74

    const res = await pay(issued.cookie, issued.csrfToken, issued.accountId, {
      amount: 50,
      method: "mobile",
      note: "Part payment at the counter"
    });

    expect(res.status).toBe(201);
    const p = res.body.payment;
    expect(p.ref).toBe("PAY-6001");
    expect(p.amount).toBe("50.00");
    expect(p.method).toBe("MOBILE");
    expect(p.principalPortion).toBe("48.54"); // 50 * 174/179.22
    expect(p.interestPortion).toBe("1.46");
    expect(p.customerName).toBe("Alice Mrema");
    expect(p.accountRef).toBe("ACC-3041");
    expect(p.recordedByName).toBe("Owner A");
    expect(p.receiptRef).toBe("RCT-7001");
    expect(p.receiptId).toBeTruthy();
    expect(p.date).not.toBeNull();

    const a = res.body.account;
    expect(a.amountPaid).toBe("50.00");
    expect(a.balance).toBe("129.22");
    expect(a.status).toBe("PARTIALLY_PAID");

    const detail = await request(app)
      .get(`/api/v1/accounts/${issued.accountId}`)
      .set("Cookie", issued.cookie);
    expect(detail.body.schedule[0]).toMatchObject({
      installment: 1,
      amountDue: "59.74",
      amountPaid: "50.00",
      status: "PARTIALLY_PAID"
    });
    expect(detail.body.schedule[1].amountPaid).toBe("0.00");
    expect(detail.body.payments).toHaveLength(1);

    const log = await prisma.auditLog.findFirst({ where: { action: { contains: "Recorded repayment" } } });
    expect(log).not.toBeNull();
    expect(log!.type).toBe("REPAYMENT");

    const notif = await prisma.notification.findFirst({ where: { title: "Payment received" } });
    expect(notif).not.toBeNull();
    expect(notif!.body).toContain("129.22"); // remaining balance
  });

  it("settles the account when the balance is cleared", async () => {
    const s = await scenario();
    const issued = await issue(s);

    await pay(issued.cookie, issued.csrfToken, issued.accountId, { amount: 50, method: "cash" }).expect(201);
    const settle = await pay(issued.cookie, issued.csrfToken, issued.accountId, {
      amount: "129.22",
      method: "bank"
    });

    expect(settle.status).toBe(201);
    const p = settle.body.payment;
    expect(p.amount).toBe("129.22");
    expect(p.principalPortion).toBe("125.46"); // remaining principal: 174.00 - 48.54
    expect(p.interestPortion).toBe("3.76");

    const a = settle.body.account;
    expect(a.status).toBe("PAID");
    expect(a.balance).toBe("0.00");
    expect(a.amountPaid).toBe("179.22");
    expect(a.nextDueDate).toBeNull();

    const detail = await request(app)
      .get(`/api/v1/accounts/${issued.accountId}`)
      .set("Cookie", issued.cookie);
    expect(detail.body.schedule.every((r: { status: string }) => r.status === "PAID")).toBe(true);

    // Settled accounts refuse further payments.
    const extra = await pay(issued.cookie, issued.csrfToken, issued.accountId, { amount: 10 });
    expect(extra.status).toBe(400);
    expect(extra.body.error.message).toMatch(/already settled/i);
  });

  it("rejects amounts above the balance, zero amounts and future dates", async () => {
    const s = await scenario();
    const issued = await issue(s);

    const over = await pay(issued.cookie, issued.csrfToken, issued.accountId, { amount: 5000 });
    expect(over.status).toBe(400);
    expect(over.body.error.message).toMatch(/cannot exceed the outstanding balance of 179\.22/);

    const zero = await pay(issued.cookie, issued.csrfToken, issued.accountId, { amount: 0 });
    expect(zero.status).toBe(400);
    expect(zero.body.error.message).toMatch(/greater than zero/i);

    const future = await pay(issued.cookie, issued.csrfToken, issued.accountId, {
      amount: 10,
      date: "2999-01-01"
    });
    expect(future.status).toBe(400);
    expect(future.body.error.message).toMatch(/future/i);

    const badMethod = await pay(issued.cookie, issued.csrfToken, issued.accountId, {
      amount: 10,
      method: "crypto"
    });
    expect(badMethod.status).toBe(400);

    expect(await prisma.payment.count()).toBe(0); // nothing slipped through
  });

  it("applies an idempotency key only once", async () => {
    const s = await scenario();
    const issued = await issue(s);
    const body = { amount: 40, method: "cash", idempotencyKey: "dup-key-0001" };

    const first = await pay(issued.cookie, issued.csrfToken, issued.accountId, body);
    expect(first.status).toBe(201);
    expect(first.body.duplicate).toBe(false);

    const replay = await pay(issued.cookie, issued.csrfToken, issued.accountId, body);
    expect(replay.status).toBe(200); // not a new resource
    expect(replay.body.duplicate).toBe(true);
    expect(replay.body.payment.id).toBe(first.body.payment.id);

    expect(await prisma.payment.count()).toBe(1);
    const detail = await request(app)
      .get(`/api/v1/accounts/${issued.accountId}`)
      .set("Cookie", issued.cookie);
    expect(detail.body.account.amountPaid).toBe("40.00"); // not applied twice
  });

  it("gates repayments by permission and keeps scope before validation", async () => {
    const s = await scenario();
    const issued = await issue(s);

    // Attendant without canRecordRepayment.
    const cant = await makeAttendant(s.shopA.id, {
      canIssueCredit: true,
      canRecordRepayment: false,
      canRegisterCustomer: true
    });
    const { cookie: cCookie, csrfToken: cCsrf } = await loginAs(cant.email);
    await pay(cCookie, cCsrf, issued.accountId, { amount: 10 }).expect(403);

    // Attendant with the permission succeeds.
    const can = await makeAttendant(s.shopA.id);
    const { cookie: aCookie, csrfToken: aCsrf } = await loginAs(can.email);
    const ok = await pay(aCookie, aCsrf, issued.accountId, { amount: 10 });
    expect(ok.status).toBe(201);
    expect(ok.body.payment.recordedByName).toBe(can.name);

    // Customer portal never passes the gate.
    const { cookie: pCookie, csrfToken: pCsrf } = await loginAs(s.portal.email);
    await pay(pCookie, pCsrf, issued.accountId, { amount: 10 }).expect(403);

    // Cross-tenant gets 403 even with an invalid body (scope first).
    const { cookie: bCookie, csrfToken: bCsrf } = await loginAs(s.ownerB.email);
    const cross = await pay(bCookie, bCsrf, issued.accountId, { amount: 0 });
    expect(cross.status).toBe(403);

    // CSRF + auth.
    await request(app)
      .post(`/api/v1/accounts/${issued.accountId}/payments`)
      .set("Cookie", issued.cookie)
      .send({ amount: 10 })
      .expect(403);
    await request(app)
      .post(`/api/v1/accounts/${issued.accountId}/payments`)
      .send({ amount: 10 })
      .expect(401);
  });
});

/* ------------------------------------------------------------ payments list */

describe("GET /payments", () => {
  async function withPayments() {
    const s = await scenario();
    const mine = await issue(s);
    await pay(mine.cookie, mine.csrfToken, mine.accountId, { amount: 50, method: "mobile" }).expect(201);
    await pay(mine.cookie, mine.csrfToken, mine.accountId, { amount: 30, method: "cash" }).expect(201);

    // One payment at another shop for isolation checks.
    const { cookie: bCookie, csrfToken: bCsrf } = await loginAs(s.ownerB.email);
    const submitted = await request(app)
      .post("/api/v1/applications")
      .set("Cookie", bCookie)
      .set("X-CSRF-Token", bCsrf)
      .set("X-Shop-Id", s.shopB.id)
      .send(cashBody(s.cB1.id));
    const idB = submitted.body.application.id;
    await request(app)
      .post(`/api/v1/applications/${idB}/approve`)
      .set("Cookie", bCookie)
      .set("X-CSRF-Token", bCsrf)
      .send({});
    const issuedB = await request(app)
      .post(`/api/v1/applications/${idB}/issue`)
      .set("Cookie", bCookie)
      .set("X-CSRF-Token", bCsrf)
      .set("X-Shop-Id", s.shopB.id)
      .send({});
    await request(app)
      .post(`/api/v1/accounts/${issuedB.body.account.id}/payments`)
      .set("Cookie", bCookie)
      .set("X-CSRF-Token", bCsrf)
      .send({ amount: 100, method: "bank" })
      .expect(201);

    return { ...s, accountId: mine.accountId };
  }

  it("lists shop payments with collection stats and method totals", async () => {
    const s = await withPayments();
    const { cookie } = await loginAs(s.ownerA.email);
    const res = await request(app).get("/api/v1/payments").set("Cookie", cookie).set("X-Shop-Id", s.shopA.id);

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(2); // never shopB's payment
    expect(res.body.stats.collectedTotal).toBe("80.00");
    expect(res.body.stats.collectedMonth).toBe("80.00"); // both recorded today
    expect(res.body.stats.count).toBe(2);
    expect(res.body.stats.methods).toEqual({
      MOBILE: { count: 1, total: "50.00" },
      CASH: { count: 1, total: "30.00" }
    });
    expect(res.body.items[0].ref).toBe("PAY-6002"); // newest first
    expect(res.body.items[0].accountRef).toBe("ACC-3041");
  });

  it("scopes customers to their own payments and admins to the platform", async () => {
    const s = await withPayments();

    const { cookie: pCookie } = await loginAs(s.portal.email);
    const mine = await request(app).get("/api/v1/payments").set("Cookie", pCookie);
    expect(mine.body.total).toBe(2);

    const { cookie: aCookie } = await loginAs(s.admin.email);
    const all = await request(app).get("/api/v1/payments").set("Cookie", aCookie);
    expect(all.body.total).toBe(3);

    const { cookie: oCookie } = await loginAs(s.ownerA.email);
    await request(app)
      .get("/api/v1/payments")
      .query({ shopId: s.shopB.id })
      .set("Cookie", oCookie)
      .set("X-Shop-Id", s.shopA.id)
      .expect(403);

    await request(app).get("/api/v1/payments").expect(401);
  });

  it("filters by method, account and search text, and paginates", async () => {
    const s = await withPayments();
    const { cookie } = await loginAs(s.ownerA.email);
    const list = (query: Record<string, string | number>) =>
      request(app).get("/api/v1/payments").set("Cookie", cookie).set("X-Shop-Id", s.shopA.id).query(query);

    expect((await list({ method: "cash" })).body.total).toBe(1); // lowercase accepted
    expect((await list({ method: "MOBILE" })).body.total).toBe(1);
    expect((await list({ accountId: s.accountId })).body.total).toBe(2);
    expect((await list({ q: "PAY-6001" })).body.total).toBe(1);
    expect((await list({ limit: 1, page: 2 })).body.items).toHaveLength(1);
    expect((await list({ limit: 1, page: 2 })).body.total).toBe(2);
  });
});
