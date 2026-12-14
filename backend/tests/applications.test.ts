/* ---------------------------------------------------------------------------
   Phase 4 - credit applications: submission (desk + portal), scoped listing,
   detail, approve/reject decisions, cancellation. Tenant isolation and the
   owner-only decision rule are asserted throughout.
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
  // Customer-portal login linked to cA1.
  const portal = await makeUser({ role: "CUSTOMER", name: "Alice Portal" });
  await prisma.customer.update({ where: { id: cA1.id }, data: { userId: portal.id } });
  return { ownerA, ownerB, admin, shopA, shopB, cA1, cA2, cB1, portal };
}

const goodsBody = (customerId: string, shopId?: string) => ({
  ...(shopId ? { shopId } : {}),
  customerId,
  type: "goods",
  items: [
    { name: "Rice 25kg", qty: 2, unitPrice: 72 },
    { name: "Cooking oil 5L", qty: 1, unitPrice: 30 }
  ],
  termMonths: 3,
  purpose: "Monthly restock"
});

const cashBody = (customerId: string, amount: number, termMonths = 2, shopId?: string) => ({
  ...(shopId ? { shopId } : {}),
  customerId,
  type: "cash",
  amount,
  termMonths,
  purpose: "School fees"
});

/* ------------------------------------------------------------------ submit */

describe("POST /applications (desk channel)", () => {
  it("submits a goods application with items, snapshot rate and a fresh ref", async () => {
    const { ownerA, shopA, cA1 } = await scenario();
    const { cookie, csrfToken } = await loginAs(ownerA.email);

    const res = await request(app)
      .post("/api/v1/applications")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .set("X-Shop-Id", shopA.id)
      .send(goodsBody(cA1.id));

    expect(res.status).toBe(201);
    const a = res.body.application;
    expect(a.ref).toMatch(/^APP-\d+$/);
    expect(a.status).toBe("PENDING");
    expect(a.channel).toBe("In shop");
    expect(a.amount).toBe("174.00"); // 2*72 + 1*30, integer-cent math
    expect(a.interestRate).toBe("12.00"); // shop rate snapshot
    expect(a.termMonths).toBe(3);
    expect(a.customer.name).toBe("Alice Mrema");
    expect(a.items).toHaveLength(2);
    expect(a.items[0].unitPrice).toBe("72.00");

    // Shop notified + audit written.
    const notif = await prisma.notification.findFirst({ where: { shopId: shopA.id, title: "New credit application" } });
    expect(notif).not.toBeNull();
    expect(notif!.body).toContain("Alice Mrema");
    expect(notif!.body).toContain("174.00");

    const log = await prisma.auditLog.findFirst({ where: { action: { contains: "New application" } } });
    expect(log).not.toBeNull();
    expect(log!.type).toBe("APPLICATION");
    expect(log!.shopId).toBe(shopA.id);
  });

  it("submits a cash application and rejects amounts above the shop maximum", async () => {
    const { ownerA, shopA, cA1 } = await scenario();
    const { cookie, csrfToken } = await loginAs(ownerA.email);
    const post = (body: unknown) =>
      request(app)
        .post("/api/v1/applications")
        .set("Cookie", cookie)
        .set("X-CSRF-Token", csrfToken)
        .set("X-Shop-Id", shopA.id)
        .send(body);

    const ok = await post(cashBody(cA1.id, 800));
    expect(ok.status).toBe(201);
    expect(ok.body.application.amount).toBe("800.00");
    expect(ok.body.application.type).toBe("CASH");
    expect(ok.body.application.items).toHaveLength(0);

    const over = await post(cashBody(cA1.id, 5001));
    expect(over.status).toBe(400);
    expect(over.body.error.message).toMatch(/above this shop's maximum/i);

    const zero = await post(cashBody(cA1.id, 0));
    expect(zero.status).toBe(400);
  });

  it("enforces term range, items requirement and shop/customer validity", async () => {
    const { ownerA, ownerB, shopA, cA1, cB1 } = await scenario();
    const { cookie, csrfToken } = await loginAs(ownerA.email);
    const post = (body: unknown, shop = shopA.id) =>
      request(app)
        .post("/api/v1/applications")
        .set("Cookie", cookie)
        .set("X-CSRF-Token", csrfToken)
        .set("X-Shop-Id", shop)
        .send(body);

    // Term outside shop min/max (1..6).
    const badTerm = await post(cashBody(cA1.id, 500, 9));
    expect(badTerm.status).toBe(400);
    expect(badTerm.body.error.message).toMatch(/term between 1 and 6/);

    // Goods with no items.
    const noItems = await post({ customerId: cA1.id, type: "goods", termMonths: 2 });
    expect(noItems.status).toBe(400);

    // Customer from ANOTHER shop cannot be submitted at this desk.
    const foreign = await post(cashBody(cB1.id, 500));
    expect(foreign.status).toBe(400);
    expect(foreign.body.error.message).toMatch(/not registered at this shop/i);

    // A suspended shop stops accepting applications.
    await prisma.shop.update({ where: { id: shopA.id }, data: { status: "SUSPENDED" } });
    const suspended = await post(cashBody(cA1.id, 500));
    expect(suspended.status).toBe(400);

    expect(await prisma.creditApplication.count()).toBe(0);
    expect(ownerB.id).toBeTruthy();
  });

  it("attendants can submit at the desk; admins cannot submit at all", async () => {
    const { ownerA, admin, shopA, cA1 } = await scenario();
    const att = await makeAttendant(shopA.id);

    const { cookie: attCookie, csrfToken: attCsrf } = await loginAs(att.email);
    const byAtt = await request(app)
      .post("/api/v1/applications")
      .set("Cookie", attCookie)
      .set("X-CSRF-Token", attCsrf)
      .set("X-Shop-Id", shopA.id)
      .send(cashBody(cA1.id, 400));
    expect(byAtt.status).toBe(201);
    expect(byAtt.body.application.channel).toBe("In shop");

    const { cookie: adminCookie, csrfToken: adminCsrf } = await loginAs(admin.email);
    const byAdmin = await request(app)
      .post("/api/v1/applications")
      .set("Cookie", adminCookie)
      .set("X-CSRF-Token", adminCsrf)
      .send(cashBody(cA1.id, 400, 2, shopA.id));
    expect(byAdmin.status).toBe(403);

    expect(ownerA.id).toBeTruthy();
  });

  it("requires CSRF and auth", async () => {
    const { ownerA, shopA, cA1 } = await scenario();
    const { cookie } = await loginAs(ownerA.email);

    await request(app)
      .post("/api/v1/applications")
      .set("Cookie", cookie)
      .set("X-Shop-Id", shopA.id)
      .send(cashBody(cA1.id, 400))
      .expect(403);

    await request(app)
      .post("/api/v1/applications")
      .set("X-Shop-Id", shopA.id)
      .send(cashBody(cA1.id, 400))
      .expect(401);
  });
});

describe("POST /applications (customer portal channel)", () => {
  it("lets an authenticated customer apply for their own record at a named shop", async () => {
    const { portal, shopA, cA1 } = await scenario();
    const { cookie, csrfToken } = await loginAs(portal.email);

    const res = await request(app)
      .post("/api/v1/applications")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send(goodsBody(cA1.id, shopA.id));

    expect(res.status).toBe(201);
    expect(res.body.application.channel).toBe("Customer portal");
    expect(res.body.application.shop.name).toBe("Alpha Store");
  });

  it("blocks applying as someone else or without a shop", async () => {
    const { portal, shopA, cA1, cA2, ownerA } = await scenario();
    const { cookie, csrfToken } = await loginAs(portal.email);
    const post = (body: unknown) =>
      request(app).post("/api/v1/applications").set("Cookie", cookie).set("X-CSRF-Token", csrfToken).send(body);

    const other = await post(goodsBody(cA2.id, shopA.id)); // cA2 is not linked to portal
    expect(other.status).toBe(403);

    const noShop = await post(goodsBody(cA1.id)); // shopId missing
    expect(noShop.status).toBe(400);

    expect(ownerA.id).toBeTruthy();
    expect(await prisma.creditApplication.count()).toBe(0);
  });

  it("403s a customer with no linked record", async () => {
    const { shopA, cA1 } = await scenario();
    const orphan = await makeUser({ role: "CUSTOMER" });
    const { cookie, csrfToken } = await loginAs(orphan.email);
    const res = await request(app)
      .post("/api/v1/applications")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send(goodsBody(cA1.id, shopA.id));
    expect(res.status).toBe(403);
    expect(res.body.error.message).toMatch(/not linked/i);
  });
});

/* -------------------------------------------------------------------- list */

describe("GET /applications", () => {
  async function withApps() {
    const s = await scenario();
    const { cookie: aCookie, csrfToken: aCsrf } = await loginAs(s.ownerA.email);
    const post = (body: unknown) =>
      request(app)
        .post("/api/v1/applications")
        .set("Cookie", aCookie)
        .set("X-CSRF-Token", aCsrf)
        .set("X-Shop-Id", s.shopA.id)
        .send(body);

    const g1 = await post(goodsBody(s.cA1.id)); // PENDING
    const c1 = await post(cashBody(s.cA2.id, 900)); // PENDING

    // Owner A decides on one of them.
    await request(app)
      .post(`/api/v1/applications/${g1.body.application.id}/approve`)
      .set("Cookie", aCookie)
      .set("X-CSRF-Token", aCsrf)
      .send({ note: "Approved after review." });

    // A second shop with its own application.
    const { cookie: bCookie, csrfToken: bCsrf } = await loginAs(s.ownerB.email);
    await request(app)
      .post("/api/v1/applications")
      .set("Cookie", bCookie)
      .set("X-CSRF-Token", bCsrf)
      .set("X-Shop-Id", s.shopB.id)
      .send(cashBody(s.cB1.id, 500));

    return { ...s, approvedId: g1.body.application.id, pendingA2: c1.body.application.id };
  }

  it("scopes shop staff to their own shop with status counts", async () => {
    const { ownerA, shopA } = await withApps();
    const { cookie } = await loginAs(ownerA.email);

    const res = await request(app)
      .get("/api/v1/applications")
      .set("Cookie", cookie)
      .set("X-Shop-Id", shopA.id);

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(2); // never shopB's application
    expect(res.body.statusCounts).toEqual({ PENDING: 1, APPROVED: 1, REJECTED: 0, DISBURSED: 0, CANCELLED: 0 });
    expect(res.body.items.every((a: { shopId: string }) => a.shopId === shopA.id)).toBe(true);
    expect(res.body.items[0].customerName).toBe("Anna Mrema"); // newest first (cA2 submitted last)
  });

  it("gives customers their own history and admins the platform view", async () => {
    const { portal, admin, ownerA, shopA } = await withApps();

    const { cookie: pCookie } = await loginAs(portal.email);
    const mine = await request(app).get("/api/v1/applications").set("Cookie", pCookie);
    expect(mine.status).toBe(200);
    expect(mine.body.total).toBe(1); // only the record linked to this login
    expect(mine.body.items[0].customer.name).toBe("Alice Mrema");

    const { cookie: aCookie } = await loginAs(admin.email);
    const all = await request(app).get("/api/v1/applications").set("Cookie", aCookie);
    expect(all.body.total).toBe(3);

    const { cookie: oCookie } = await loginAs(ownerA.email);
    const denied = await request(app)
      .get("/api/v1/applications")
      .query({ shopId: "sh_other" })
      .set("Cookie", oCookie)
      .set("X-Shop-Id", shopA.id);
    expect(denied.status).toBe(403);
  });

  it("filters by status, type and search text, and paginates", async () => {
    const { ownerA, shopA } = await withApps();
    const { cookie } = await loginAs(ownerA.email);
    const list = (query: Record<string, string | number>) =>
      request(app).get("/api/v1/applications").set("Cookie", cookie).set("X-Shop-Id", shopA.id).query(query);

    const pending = await list({ status: "pending" }); // lowercase accepted
    expect(pending.body.total).toBe(1);

    const goods = await list({ type: "GOODS" });
    expect(goods.body.total).toBe(1);

    const q = await list({ q: "Alice" });
    expect(q.body.total).toBe(1);

    const qRef = await list({ q: "APP-" });
    expect(qRef.body.total).toBe(2);

    const page2 = await list({ limit: 1, page: 2 });
    expect(page2.body.total).toBe(2);
    expect(page2.body.items).toHaveLength(1);
  });

  it("401s anonymous callers", async () => {
    await request(app).get("/api/v1/applications").expect(401);
  });
});

/* ------------------------------------------------------------------ detail */

describe("GET /applications/:id", () => {
  it("returns full detail with items to shop members", async () => {
    const { ownerA, shopA, cA1 } = await scenario();
    const { cookie, csrfToken } = await loginAs(ownerA.email);
    const created = await request(app)
      .post("/api/v1/applications")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .set("X-Shop-Id", shopA.id)
      .send(goodsBody(cA1.id));

    const res = await request(app)
      .get(`/api/v1/applications/${created.body.application.id}`)
      .set("Cookie", cookie);

    expect(res.status).toBe(200);
    expect(res.body.application.ref).toBe(created.body.application.ref);
    expect(res.body.application.items).toHaveLength(2);
    expect(res.body.application.shop.name).toBe("Alpha Store");
    expect(res.body.application.account).toBeNull(); // issuance comes in Phase 5
    expect(res.body.submittedByName).toBe("Owner A");
  });

  it("403s across tenants, 403s foreign customers, 401s anonymous", async () => {
    const { ownerA, ownerB, portal, cA1, shopA, shopB } = await scenario();
    const { cookie: aCookie, csrfToken: aCsrf } = await loginAs(ownerA.email);
    const created = await request(app)
      .post("/api/v1/applications")
      .set("Cookie", aCookie)
      .set("X-CSRF-Token", aCsrf)
      .set("X-Shop-Id", shopA.id)
      .send(goodsBody(cA1.id));
    const id = created.body.application.id;

    const { cookie: bCookie } = await loginAs(ownerB.email);
    await request(app).get(`/api/v1/applications/${id}`).set("Cookie", bCookie).expect(403);

    // A customer at shopB has no business reading it either.
    const cBUser = await makeUser({ role: "CUSTOMER" });
    await prisma.customer.update({
      where: { id: (await makeCustomer(shopB.id)).id },
      data: { userId: cBUser.id }
    });
    const { cookie: cbCookie } = await loginAs(cBUser.email);
    await request(app).get(`/api/v1/applications/${id}`).set("Cookie", cbCookie).expect(403);

    const { cookie: pCookie } = await loginAs(portal.email);
    await request(app).get(`/api/v1/applications/${id}`).set("Cookie", pCookie).expect(200); // own record

    await request(app).get(`/api/v1/applications/${id}`).expect(401);
    await request(app).get("/api/v1/applications/app_nope").set("Cookie", aCookie).expect(404);
  });
});

/* --------------------------------------------------------------- decisions */

describe("approve / reject", () => {
  async function pendingApp() {
    const s = await scenario();
    const { cookie, csrfToken } = await loginAs(s.ownerA.email);
    const created = await request(app)
      .post("/api/v1/applications")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .set("X-Shop-Id", s.shopA.id)
      .send(goodsBody(s.cA1.id));
    return { ...s, cookie, csrfToken, appId: created.body.application.id };
  }

  it("approves a pending application: status, note, reviewer, notification, audit", async () => {
    const { cookie, csrfToken, appId, shopA } = await pendingApp();

    const res = await request(app)
      .post(`/api/v1/applications/${appId}/approve`)
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({ note: "Good repayment history." });

    expect(res.status).toBe(200);
    expect(res.body.application.status).toBe("APPROVED");
    expect(res.body.application.decisionNote).toBe("Good repayment history.");
    expect(res.body.application.reviewedByName).toBe("Owner A");
    expect(res.body.application.decidedAt).not.toBeNull();

    const notif = await prisma.notification.findFirst({
      where: { customerId: res.body.application.customerId, title: "Your application was approved" }
    });
    expect(notif).not.toBeNull();
    expect(notif!.type).toBe("SUCCESS");
    expect(notif!.body).toContain("approved");

    const log = await prisma.auditLog.findFirst({ where: { action: { contains: "Approved application" } } });
    expect(log).not.toBeNull();
    expect(log!.shopId).toBe(shopA.id);

    // Deciding twice fails.
    const again = await request(app)
      .post(`/api/v1/applications/${appId}/approve`)
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({});
    expect(again.status).toBe(400);
    expect(again.body.error.message).toMatch(/already been decided/i);
  });

  it("rejects with a required reason and warns the customer", async () => {
    const { cookie, csrfToken, appId } = await pendingApp();

    const missing = await request(app)
      .post(`/api/v1/applications/${appId}/reject`)
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({});
    expect(missing.status).toBe(400);
    expect(missing.body.error.message).toMatch(/reason is required/i);

    const res = await request(app)
      .post(`/api/v1/applications/${appId}/reject`)
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({ reason: "Limited repayment history with this shop." });
    expect(res.status).toBe(200);
    expect(res.body.application.status).toBe("REJECTED");
    expect(res.body.application.decisionNote).toBe("Limited repayment history with this shop.");

    const notif = await prisma.notification.findFirst({ where: { title: "Application not approved" } });
    expect(notif).not.toBeNull();
    expect(notif!.type).toBe("WARNING");
    expect(notif!.body).toContain("Limited repayment history");

    const log = await prisma.auditLog.findFirst({ where: { action: { contains: "Rejected application" } } });
    expect(log).not.toBeNull();
  });

  it("keeps decisions with the owner: attendants, customers and strangers get 403", async () => {
    const { appId, shopA, ownerA, ownerB, portal } = await pendingApp();
    const att = await makeAttendant(shopA.id, {
      canIssueCredit: true,
      canRecordRepayment: true,
      canRegisterCustomer: true
    });

    const { cookie: attCookie, csrfToken: attCsrf } = await loginAs(att.email);
    const byAtt = await request(app)
      .post(`/api/v1/applications/${appId}/approve`)
      .set("Cookie", attCookie)
      .set("X-CSRF-Token", attCsrf)
      .send({});
    expect(byAtt.status).toBe(403);
    expect(byAtt.body.error.message).toMatch(/shop owner/i);

    const { cookie: pCookie, csrfToken: pCsrf } = await loginAs(portal.email);
    await request(app)
      .post(`/api/v1/applications/${appId}/approve`)
      .set("Cookie", pCookie)
      .set("X-CSRF-Token", pCsrf)
      .send({})
      .expect(403);

    const { cookie: bCookie, csrfToken: bCsrf } = await loginAs(ownerB.email);
    await request(app)
      .post(`/api/v1/applications/${appId}/approve`)
      .set("Cookie", bCookie)
      .set("X-CSRF-Token", bCsrf)
      .send({})
      .expect(403); // scope check: not a member of shopA

    // CSRF + auth still required.
    const { cookie, csrfToken } = await loginAs(ownerA.email);
    await request(app)
      .post(`/api/v1/applications/${appId}/approve`)
      .set("Cookie", cookie)
      .send({})
      .expect(403);
    await request(app).post(`/api/v1/applications/${appId}/approve`).send({}).expect(401);

    const db = await prisma.creditApplication.findUnique({ where: { id: appId } });
    expect(db!.status).toBe("PENDING"); // nothing got through
  });

  it("scope check runs before body validation (cross-tenant gets 403, not 400)", async () => {
    const { ownerA, ownerB, shopA, cA1 } = await scenario();
    const { cookie: aCookie, csrfToken: aCsrf } = await loginAs(ownerA.email);
    const created = await request(app)
      .post("/api/v1/applications")
      .set("Cookie", aCookie)
      .set("X-CSRF-Token", aCsrf)
      .set("X-Shop-Id", shopA.id)
      .send(goodsBody(cA1.id));

    // ownerB is not a member of shopA; an invalid body must not mask the 403.
    const { cookie: bCookie, csrfToken: bCsrf } = await loginAs(ownerB.email);
    const res = await request(app)
      .post(`/api/v1/applications/${created.body.application.id}/reject`)
      .set("Cookie", bCookie)
      .set("X-CSRF-Token", bCsrf)
      .send({ reason: "" }); // invalid body, but scope must win
    expect(res.status).toBe(403);
  });
});

/* ------------------------------------------------------------------ cancel */

describe("POST /applications/:id/cancel", () => {
  it("lets the customer withdraw their own pending application", async () => {
    const { portal, shopA, cA1 } = await scenario();
    const { cookie, csrfToken } = await loginAs(portal.email);
    const created = await request(app)
      .post("/api/v1/applications")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send(goodsBody(cA1.id, shopA.id));

    const res = await request(app)
      .post(`/api/v1/applications/${created.body.application.id}/cancel`)
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({ reason: "Found another plan." });

    expect(res.status).toBe(200);
    expect(res.body.application.status).toBe("CANCELLED");
    expect(res.body.application.decisionNote).toBe("Found another plan.");

    const log = await prisma.auditLog.findFirst({ where: { action: { contains: "Cancelled application" } } });
    expect(log).not.toBeNull();
  });

  it("blocks cancelling decided applications and non-pending states", async () => {
    const { ownerA, shopA, cA1 } = await scenario();
    const { cookie, csrfToken } = await loginAs(ownerA.email);
    const created = await request(app)
      .post("/api/v1/applications")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .set("X-Shop-Id", shopA.id)
      .send(cashBody(cA1.id, 300));
    const id = created.body.application.id;

    await request(app)
      .post(`/api/v1/applications/${id}/approve`)
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({})
      .expect(200);

    const res = await request(app)
      .post(`/api/v1/applications/${id}/cancel`)
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({});
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/only pending/i);
  });

  it("attendants may only cancel what they submitted", async () => {
    const { ownerA, shopA, cA1 } = await scenario();
    const att = await makeAttendant(shopA.id);
    const att2 = await makeAttendant(shopA.id);

    // Attendant 1 submits.
    const { cookie: a1Cookie, csrfToken: a1Csrf } = await loginAs(att.email);
    const created = await request(app)
      .post("/api/v1/applications")
      .set("Cookie", a1Cookie)
      .set("X-CSRF-Token", a1Csrf)
      .set("X-Shop-Id", shopA.id)
      .send(cashBody(cA1.id, 250));
    const id = created.body.application.id;

    // Attendant 2 cannot cancel it.
    const { cookie: a2Cookie, csrfToken: a2Csrf } = await loginAs(att2.email);
    const denied = await request(app)
      .post(`/api/v1/applications/${id}/cancel`)
      .set("Cookie", a2Cookie)
      .set("X-CSRF-Token", a2Csrf)
      .send({});
    expect(denied.status).toBe(403);

    // The owner can.
    const { cookie, csrfToken } = await loginAs(ownerA.email);
    const ok = await request(app)
      .post(`/api/v1/applications/${id}/cancel`)
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({ reason: "Customer changed their mind." });
    expect(ok.status).toBe(200);
    expect(ok.body.application.status).toBe("CANCELLED");
  });
});

/* -------------------------------------------------------------- references */

describe("reference generation", () => {
  it("issues sequential unique APP-#### refs", async () => {
    const { ownerA, shopA, cA1, cA2 } = await scenario();
    const { cookie, csrfToken } = await loginAs(ownerA.email);
    const post = (body: unknown) =>
      request(app)
        .post("/api/v1/applications")
        .set("Cookie", cookie)
        .set("X-CSRF-Token", csrfToken)
        .set("X-Shop-Id", shopA.id)
        .send(body);

    const r1 = await post(cashBody(cA1.id, 100));
    const r2 = await post(cashBody(cA2.id, 200));
    const r3 = await post(cashBody(cA1.id, 300));

    const refs = [r1, r2, r3].map((r) => r.body.application.ref);
    expect(new Set(refs).size).toBe(3);
    const nums = refs.map((r) => Number(r.slice(4)));
    expect(nums[1]).toBe(nums[0] + 1);
    expect(nums[2]).toBe(nums[1] + 1);
  });
});
