/* ---------------------------------------------------------------------------
   Phase 3 - customers: shop-scoped CRUD, duplicate-phone rules, attendant
   permission gate, admin platform view. Tenant isolation asserted throughout.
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
  const shopA = await makeShop(ownerA.id, { name: "Alpha Store" });
  const shopB = await makeShop(ownerB.id, { name: "Beta Store" });
  const cA1 = await makeCustomer(shopA.id, { name: "Alice Mrema", phone: "+255765111222", occupation: "Teacher" });
  const cA2 = await makeCustomer(shopA.id, { name: "Anna Mrema", phone: "+255765333444", creditLimit: 2000 });
  const cB1 = await makeCustomer(shopB.id, { name: "Bob Shira", phone: "+255765555666" });
  return { ownerA, ownerB, admin, shopA, shopB, cA1, cA2, cB1 };
}

/* ------------------------------------------------------------------- list */

describe("GET /customers", () => {
  it("scopes shop users to their own shop", async () => {
    const { ownerA, shopA, cA1, cA2 } = await scenario();
    const { cookie } = await loginAs(ownerA.email);

    const res = await request(app)
      .get("/api/v1/customers")
      .set("Cookie", cookie)
      .set("X-Shop-Id", shopA.id);

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(2);
    const ids = res.body.items.map((c: { id: string }) => c.id);
    expect(ids).toContain(cA1.id);
    expect(ids).toContain(cA2.id);
    expect(res.body.items.every((c: { shopName: string }) => c.shopName === "Alpha Store")).toBe(true);
    expect(res.body.stats.total).toBe(2);
    expect(Number(res.body.stats.avgLimit)).toBe(1500);
  });

  it("rejects a mismatched x-shop-id header", async () => {
    const { ownerA, shopB } = await scenario();
    const { cookie } = await loginAs(ownerA.email);
    const res = await request(app)
      .get("/api/v1/customers")
      .set("Cookie", cookie)
      .set("X-Shop-Id", shopB.id);
    expect(res.status).toBe(403);
  });

  it("lets admins read platform-wide or filter by shop", async () => {
    const { admin, shopB } = await scenario();
    const { cookie } = await loginAs(admin.email);

    const all = await request(app).get("/api/v1/customers").set("Cookie", cookie);
    expect(all.body.total).toBe(3);

    const filtered = await request(app)
      .get("/api/v1/customers")
      .query({ shopId: shopB.id })
      .set("Cookie", cookie);
    expect(filtered.body.total).toBe(1);
    expect(filtered.body.items[0].name).toBe("Bob Shira");
  });

  it("searches, sorts and paginates", async () => {
    const { ownerA, shopA } = await scenario();
    const { cookie } = await loginAs(ownerA.email);
    const list = (query: Record<string, string | number>) =>
      request(app)
        .get("/api/v1/customers")
        .set("Cookie", cookie)
        .set("X-Shop-Id", shopA.id)
        .query(query);

    const q = await list({ q: "Mrema" });
    expect(q.body.total).toBe(2);

    const phone = await list({ q: "765111" });
    expect(phone.body.total).toBe(1);
    expect(phone.body.items[0].name).toBe("Alice Mrema");

    const sorted = await list({ sort: "limit" });
    expect(sorted.body.items[0].name).toBe("Anna Mrema"); // 2000 > 1000

    const page2 = await list({ limit: 1, page: 2, sort: "name" });
    expect(page2.body.total).toBe(2);
    expect(page2.body.items).toHaveLength(1);
  });

  it("401s anonymous and 403s customer-portal users", async () => {
    const { shopA } = await scenario();
    await request(app).get("/api/v1/customers").expect(401);

    const portal = await makeUser({ role: "CUSTOMER" });
    const { cookie } = await loginAs(portal.email);
    const res = await request(app)
      .get("/api/v1/customers")
      .set("Cookie", cookie)
      .set("X-Shop-Id", shopA.id);
    expect(res.status).toBe(403);
  });
});

/* ----------------------------------------------------------------- create */

describe("POST /customers", () => {
  it("creates a customer in the caller's shop with the default limit", async () => {
    const { ownerA, shopA } = await scenario();
    const { cookie, csrfToken } = await loginAs(ownerA.email);

    const res = await request(app)
      .post("/api/v1/customers")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({
        name: "New Person",
        phone: "+255 765 777 888",
        email: "new.person@gmail.com",
        occupation: "Driver",
        address: "12 New Street"
      });

    expect(res.status).toBe(201);
    expect(res.body.customer.shopId).toBe(shopA.id);
    expect(res.body.customer.creditLimit).toBe("1000.00"); // money serializes as string
    expect(res.body.customer.hasPortalLogin).toBe(false);

    const log = await prisma.auditLog.findFirst({ where: { action: "Added customer" } });
    expect(log).not.toBeNull();
    expect(log!.shopId).toBe(shopA.id);
  });

  it("links a registered customer portal account by email", async () => {
    const { ownerA, shopA } = await scenario();
    const portal = await makeUser({
      role: "CUSTOMER",
      name: "Portal Customer",
      email: "portal.customer@example.test"
    });
    const { cookie, csrfToken } = await loginAs(ownerA.email);

    const created = await request(app)
      .post("/api/v1/customers")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({
        name: portal.name,
        phone: "+255 765 888 999",
        email: portal.email
      });

    expect(created.status).toBe(201);
    expect(created.body.customer.shopId).toBe(shopA.id);
    expect(created.body.customer.hasPortalLogin).toBe(true);

    const { cookie: portalCookie } = await loginAs(portal.email);
    const me = await request(app).get("/api/v1/auth/me").set("Cookie", portalCookie);
    expect(me.body.customerId).toBe(created.body.customer.id);
  });

  it("accepts a numeric creditLimit and normalizes the phone", async () => {
    const { ownerA } = await scenario();
    const { cookie, csrfToken } = await loginAs(ownerA.email);

    const res = await request(app)
      .post("/api/v1/customers")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({ name: "Limit Test", phone: "+255 765 000 111", creditLimit: 2500 });
    expect(res.status).toBe(201);
    expect(res.body.customer.creditLimit).toBe("2500.00");
    expect(res.body.customer.phone).toBe("+255765000111"); // compact form stored
  });

  it("blocks duplicate phones within the shop (format-insensitive) but allows other shops", async () => {
    const { ownerA, ownerB, cA1 } = await scenario();
    const { cookie, csrfToken } = await loginAs(ownerA.email);

    // Same digits, different formatting -> 409.
    const dup = await request(app)
      .post("/api/v1/customers")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({ name: "Twin", phone: "+255 765 111 222" });
    expect(dup.status).toBe(409);
    expect(dup.body.error.message).toMatch(/already exists/i);
    expect(cA1.id).toBeTruthy();

    // Same digits at ANOTHER shop -> allowed (per-tenant records).
    const { cookie: bCookie, csrfToken: bCsrf } = await loginAs(ownerB.email);
    const other = await request(app)
      .post("/api/v1/customers")
      .set("Cookie", bCookie)
      .set("X-CSRF-Token", bCsrf)
      .send({ name: "Same Phone Elsewhere", phone: "+255765111222" });
    expect(other.status).toBe(201);
  });

  it("validates name, phone and money", async () => {
    const { ownerA } = await scenario();
    const { cookie, csrfToken } = await loginAs(ownerA.email);
    const post = (body: Record<string, unknown>) =>
      request(app)
        .post("/api/v1/customers")
        .set("Cookie", cookie)
        .set("X-CSRF-Token", csrfToken)
        .send(body);

    await post({ name: "X", phone: "+255765111222" }).expect(400);
    await post({ name: "Valid Name", phone: "+12345" }).expect(400);
    await post({ name: "Valid Name", phone: "+255765111222", creditLimit: -5 }).expect(400);
    await post({ name: "Valid Name", phone: "+255765111222", creditLimit: "abc" }).expect(400);
    expect(await prisma.customer.count()).toBe(3); // nothing partial (scenario has 3)
  });

  it("enforces the attendant canRegisterCustomer permission", async () => {
    const { shopA } = await scenario();
    const allowed = await makeAttendant(shopA.id, {
      canIssueCredit: true,
      canRecordRepayment: true,
      canRegisterCustomer: true
    });
    const denied = await makeAttendant(shopA.id, {
      canIssueCredit: true,
      canRecordRepayment: true,
      canRegisterCustomer: false
    });

    const { cookie: okCookie, csrfToken: okCsrf } = await loginAs(allowed.email);
    const ok = await request(app)
      .post("/api/v1/customers")
      .set("Cookie", okCookie)
      .set("X-CSRF-Token", okCsrf)
      .send({ name: "By Attendant", phone: "+255765909090" });
    expect(ok.status).toBe(201);

    const { cookie: noCookie, csrfToken: noCsrf } = await loginAs(denied.email);
    const no = await request(app)
      .post("/api/v1/customers")
      .set("Cookie", noCookie)
      .set("X-CSRF-Token", noCsrf)
      .send({ name: "Blocked", phone: "+255765919191" });
    expect(no.status).toBe(403);
    expect(no.body.error.message).toMatch(/permission/i);
  });

  it("requires CSRF", async () => {
    const { ownerA } = await scenario();
    const { cookie } = await loginAs(ownerA.email);
    await request(app)
      .post("/api/v1/customers")
      .set("Cookie", cookie)
      .send({ name: "No CSRF", phone: "+255765929292" })
      .expect(403);
  });

  it("admins must name the shop; bogus shop 404s", async () => {
    const { admin, shopA } = await scenario();
    const { cookie, csrfToken } = await loginAs(admin.email);

    const noShop = await request(app)
      .post("/api/v1/customers")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({ name: "No Shop", phone: "+255765939393" });
    expect(noShop.status).toBe(400);

    const bogus = await request(app)
      .post("/api/v1/customers")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({ name: "Bogus", phone: "+255765949494", shopId: "sh_nope" });
    expect(bogus.status).toBe(404);

    const ok = await request(app)
      .post("/api/v1/customers")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({ name: "Admin Created", phone: "+255765959595", shopId: shopA.id });
    expect(ok.status).toBe(201);
    expect(ok.body.customer.shopId).toBe(shopA.id);
  });
});

/* ------------------------------------------------------------------- read */

describe("GET /customers/:id", () => {
  it("returns the record + stats to members of its shop", async () => {
    const { ownerA, cA1 } = await scenario();
    const { cookie } = await loginAs(ownerA.email);

    const res = await request(app).get(`/api/v1/customers/${cA1.id}`).set("Cookie", cookie);
    expect(res.status).toBe(200);
    expect(res.body.customer.name).toBe("Alice Mrema");
    expect(res.body.shop.name).toBe("Alpha Store");
    expect(res.body.stats).toEqual({ openAccounts: 0, outstanding: "0.00", applications: 0, payments: 0 });
  });

  it("403s across tenants and 401s anonymous", async () => {
    const { ownerB, cA1 } = await scenario();
    const { cookie } = await loginAs(ownerB.email);
    await request(app).get(`/api/v1/customers/${cA1.id}`).set("Cookie", cookie).expect(403);
    await request(app).get(`/api/v1/customers/${cA1.id}`).expect(401);
    await request(app).get("/api/v1/customers/c_nope").set("Cookie", cookie).expect(404);
  });

  it("admins can read any customer", async () => {
    const { admin, cB1 } = await scenario();
    const { cookie } = await loginAs(admin.email);
    const res = await request(app).get(`/api/v1/customers/${cB1.id}`).set("Cookie", cookie);
    expect(res.status).toBe(200);
    expect(res.body.customer.name).toBe("Bob Shira");
  });
});

/* ----------------------------------------------------------------- update */

describe("PATCH /customers/:id", () => {
  it("updates fields, validates money and writes audit", async () => {
    const { ownerA, cA1 } = await scenario();
    const { cookie, csrfToken } = await loginAs(ownerA.email);

    const res = await request(app)
      .patch(`/api/v1/customers/${cA1.id}`)
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({ name: "Alice Mrema Jr", creditLimit: 1750, status: "INACTIVE", notes: "Moved away" });

    expect(res.status).toBe(200);
    expect(res.body.customer.name).toBe("Alice Mrema Jr");
    expect(res.body.customer.creditLimit).toBe("1750.00");
    expect(res.body.customer.status).toBe("INACTIVE");

    const db = await prisma.customer.findUnique({ where: { id: cA1.id } });
    expect(db!.notes).toBe("Moved away");

    const log = await prisma.auditLog.findFirst({ where: { action: "Updated customer" } });
    expect(log).not.toBeNull();

    await request(app)
      .patch(`/api/v1/customers/${cA1.id}`)
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({ creditLimit: "not-money" })
      .expect(400);
  });

  it("blocks cross-shop updates", async () => {
    const { ownerB, cA1 } = await scenario();
    const { cookie, csrfToken } = await loginAs(ownerB.email);
    const res = await request(app)
      .patch(`/api/v1/customers/${cA1.id}`)
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({ name: "Hijacked" });
    expect(res.status).toBe(403);
    const db = await prisma.customer.findUnique({ where: { id: cA1.id } });
    expect(db!.name).toBe("Alice Mrema");
  });

  it("blocks duplicate phone moves within the shop", async () => {
    const { ownerA, cA1, cA2 } = await scenario();
    const { cookie, csrfToken } = await loginAs(ownerA.email);
    const res = await request(app)
      .patch(`/api/v1/customers/${cA1.id}`)
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({ phone: cA2.phone });
    expect(res.status).toBe(409);
  });

  it("gates attendants without the permission", async () => {
    const { shopA, cA1 } = await scenario();
    const denied = await makeAttendant(shopA.id, {
      canIssueCredit: true,
      canRecordRepayment: true,
      canRegisterCustomer: false
    });
    const { cookie, csrfToken } = await loginAs(denied.email);
    const res = await request(app)
      .patch(`/api/v1/customers/${cA1.id}`)
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({ name: "Nope" });
    expect(res.status).toBe(403);
  });

  it("requires auth and CSRF", async () => {
    const { ownerA, cA1 } = await scenario();
    const { cookie } = await loginAs(ownerA.email);
    await request(app).patch(`/api/v1/customers/${cA1.id}`).send({ name: "X" }).expect(401);
    await request(app)
      .patch(`/api/v1/customers/${cA1.id}`)
      .set("Cookie", cookie)
      .send({ name: "X" })
      .expect(403);
  });
});
