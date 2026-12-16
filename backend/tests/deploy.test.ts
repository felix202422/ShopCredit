/* ---------------------------------------------------------------------------
   Deployment-readiness suite: public contact form, platform settings, admin
   user management, audit inbox, self-service profile, payment reminders,
   credit-limit enforcement (submission + issuance), maintenance-mode login
   gate, failed sign-in audits and the concurrent-repayment row lock.
   --------------------------------------------------------------------------- */
import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { prisma } from "../src/config/prisma";
import { app, loginAs, makeCustomer, makeShop, makeUser, resetDb } from "./helpers";

beforeEach(resetDb);

async function scenario() {
  const owner = await makeUser({ role: "SHOP", name: "Shop Owner" });
  const admin = await makeUser({ role: "ADMIN", name: "Platform Admin" });
  const otherAdmin = await makeUser({ role: "ADMIN", name: "Second Admin" });
  const shop = await makeShop(owner.id, { name: "Deploy Shop" }); // rate 12, max 5000
  const customer = await makeCustomer(shop.id, { name: "Alice Mrema", phone: "+255765111222" });
  const portal = await makeUser({ role: "CUSTOMER", name: "Alice Portal" });
  await prisma.customer.update({ where: { id: customer.id }, data: { userId: portal.id } });
  return { owner, admin, otherAdmin, shop, customer, portal };
}

const cashBody = (customerId: string, amount: number, termMonths = 2) => ({
  customerId,
  type: "cash",
  amount,
  termMonths,
  purpose: "School fees"
});

/** Submit + approve an application as the owner; returns ids and session. */
async function approvedApp(
  s: Awaited<ReturnType<typeof scenario>>,
  body: ReturnType<typeof cashBody> = cashBody(s.customer.id, 800)
) {
  const { cookie, csrfToken } = await loginAs(s.owner.email);
  const submitted = await request(app)
    .post("/api/v1/applications")
    .set("Cookie", cookie)
    .set("X-CSRF-Token", csrfToken)
    .set("X-Shop-Id", s.shop.id)
    .send(body);
  expect(submitted.status).toBe(201);
  const id = submitted.body.application.id;
  const approved = await request(app)
    .post(`/api/v1/applications/${id}/approve`)
    .set("Cookie", cookie)
    .set("X-CSRF-Token", csrfToken)
    .send({});
  expect(approved.status).toBe(200);
  return { id, cookie, csrfToken };
}

/** Issues an approved application and returns the credit account id. */
async function issueAccount(s: Awaited<ReturnType<typeof scenario>>, body?: ReturnType<typeof cashBody>) {
  const pending = await approvedApp(s, body);
  const res = await request(app)
    .post(`/api/v1/applications/${pending.id}/issue`)
    .set("Cookie", pending.cookie)
    .set("X-CSRF-Token", pending.csrfToken)
    .set("X-Shop-Id", s.shop.id)
    .send({});
  expect(res.status).toBe(201);
  return { ...pending, accountId: res.body.account.id as string, account: res.body.account };
}

/* ------------------------------------------------------------- contact form */

describe("POST /contact (public)", () => {
  const valid = {
    name: "Amina Yusuf",
    email: "amina@example.com",
    role: "Shop owner",
    topic: "Bring ShopCredit to my shop",
    message: "I run a duka in Kinondoni and want to try ShopCredit."
  };

  it("stores a message and answers 201 without requiring a session", async () => {
    const res = await request(app).post("/api/v1/contact").send(valid);
    expect(res.status).toBe(201);
    expect(res.body.ok).toBe(true);

    const row = await prisma.contactMessage.findFirst({ where: { email: valid.email } });
    expect(row).not.toBeNull();
    expect(row!.name).toBe(valid.name);
    expect(row!.message).toContain("Kinondoni");
    expect(row!.handledAt).toBeNull();
  });

  it("validates name, email and message length with 400", async () => {
    await request(app).post("/api/v1/contact").send({ ...valid, email: "nope" }).expect(400);
    await request(app).post("/api/v1/contact").send({ ...valid, name: "A" }).expect(400);
    await request(app).post("/api/v1/contact").send({ ...valid, message: "short" }).expect(400);
    expect(await prisma.contactMessage.count()).toBe(0);
  });

  it("is listed in the admin inbox without leaking the stored IP", async () => {
    await request(app).post("/api/v1/contact").send(valid).expect(201);

    const admin = await makeUser({ role: "ADMIN" });
    const { cookie, csrfToken } = await loginAs(admin.email);
    const res = await request(app)
      .get("/api/v1/admin/contact")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.items[0].email).toBe(valid.email);
    expect(JSON.stringify(res.body)).not.toContain('"ip"');
  });

  it("requires admin role and a session for the inbox", async () => {
    const owner = await makeUser({ role: "SHOP" });
    const { cookie, csrfToken } = await loginAs(owner.email);
    await request(app).get("/api/v1/admin/contact").set("Cookie", cookie).expect(403);
    await request(app).get("/api/v1/admin/contact").set("X-CSRF-Token", csrfToken).expect(401);
  });
});

/* --------------------------------------------------------- platform settings */

describe("platform settings", () => {
  it("serves the documented defaults to admins", async () => {
    const admin = await makeUser({ role: "ADMIN" });
    const { cookie } = await loginAs(admin.email);
    const res = await request(app).get("/api/v1/admin/settings").set("Cookie", cookie);
    expect(res.status).toBe(200);
    expect(res.body.settings).toMatchObject({
      name: "ShopCredit",
      supportEmail: "support@shopcredit.co.tz",
      supportPhone: "+255 715 010 000",
      defaultRate: 12,
      maxCreditLimit: 8000,
      currency: "TZS",
      timezone: "Africa/Dar_es_Salaam",
      allowRegistrations: true,
      requireShopApproval: true,
      maintenanceMode: false
    });
  });

  it("persists an update, audits it and is refused to non-admins", async () => {
    const s = await scenario();
    const { cookie: aCookie, csrfToken: aCsrf } = await loginAs(s.admin.email);

    const res = await request(app)
      .patch("/api/v1/admin/settings")
      .set("Cookie", aCookie)
      .set("X-CSRF-Token", aCsrf)
      .send({
        name: "ShopCredit TZ",
        supportEmail: "help@shopcredit.co.tz",
        supportPhone: "+255 715 010 001",
        defaultRate: 15,
        maxCreditLimit: 12000,
        currency: "TZS",
        timezone: "Africa/Dar_es_Salaam",
        allowRegistrations: false,
        requireShopApproval: false,
        maintenanceMode: false
      });
    expect(res.status).toBe(200);
    expect(res.body.settings.defaultRate).toBe(15);

    const stored = await prisma.platformSetting.findUnique({ where: { key: "platform" } });
    expect(stored).not.toBeNull();

    const log = await prisma.auditLog.findFirst({ where: { action: "Updated platform settings" } });
    expect(log).not.toBeNull();
    expect(log!.type).toBe("SETTINGS");

    // Owner: read and write both forbidden.
    const { cookie: oCookie, csrfToken: oCsrf } = await loginAs(s.owner.email);
    await request(app).get("/api/v1/admin/settings").set("Cookie", oCookie).expect(403);
    await request(app)
      .patch("/api/v1/admin/settings")
      .set("Cookie", oCookie)
      .set("X-CSRF-Token", oCsrf)
      .send({ maintenanceMode: true })
      .expect(403);
  });

  it("rejects malformed payloads", async () => {
    const admin = await makeUser({ role: "ADMIN" });
    const { cookie, csrfToken } = await loginAs(admin.email);
    await request(app)
      .patch("/api/v1/admin/settings")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({ name: "X", supportEmail: "not-an-email" })
      .expect(400);
    // Missing CSRF is a 403, not a validation error.
    await request(app).patch("/api/v1/admin/settings").set("Cookie", cookie).send({}).expect(403);
  });
});

/* ------------------------------------------------------------- admin users */

describe("admin user management", () => {
  it("lists users with lowercase role/status and total", async () => {
    const s = await scenario();
    const { cookie } = await loginAs(s.admin.email);
    const res = await request(app).get("/api/v1/admin/users").set("Cookie", cookie);
    expect(res.status).toBe(200);
    expect(res.body.total).toBeGreaterThanOrEqual(3);
    const row = res.body.items.find((u: { email: string }) => u.email === s.owner.email);
    expect(row.role).toBe("shop");
    expect(row.status).toBe("active");
    expect(JSON.stringify(res.body)).not.toContain("passwordHash");
  });

  it("deactivates a user, kills their sessions and reactivates them", async () => {
    const s = await scenario();
    const victim = await makeUser({ role: "ATTENDANT", name: "Temp Staff" });
    await prisma.shopMembership.create({
      data: { shopId: s.shop.id, userId: victim.id, role: "ATTENDANT", status: "ACTIVE" }
    });
    const victimSession = await loginAs(victim.email);
    const { cookie: aCookie, csrfToken: aCsrf } = await loginAs(s.admin.email);

    const res = await request(app)
      .patch(`/api/v1/admin/users/${victim.id}/status`)
      .set("Cookie", aCookie)
      .set("X-CSRF-Token", aCsrf)
      .send({ status: "inactive" }); // lowercase accepted
    expect(res.status).toBe(200);

    // Live session is gone and sign-in is refused.
    await request(app).get("/api/v1/auth/me").set("Cookie", victimSession.cookie).expect(401);
    await request(app)
      .post("/api/v1/auth/login")
      .send({ email: victim.email, password: "shopcredit" })
      .expect(403);

    // Reactivate.
    await request(app)
      .patch(`/api/v1/admin/users/${victim.id}/status`)
      .set("Cookie", aCookie)
      .set("X-CSRF-Token", aCsrf)
      .send({ status: "ACTIVE" })
      .expect(200);
    await loginAs(victim.email);
  });

  it("blocks self-deactivation and lets an admin deactivate a peer", async () => {
    const s = await scenario();
    const { cookie, csrfToken } = await loginAs(s.admin.email);

    // Never let an administrator lock their own account out.
    await request(app)
      .patch(`/api/v1/admin/users/${s.admin.id}/status`)
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "INACTIVE" })
      .expect(400);
    expect((await prisma.user.findUnique({ where: { id: s.admin.id } }))!.status).toBe("ACTIVE");

    // Peers can be deactivated while at least one admin remains.
    await request(app)
      .patch(`/api/v1/admin/users/${s.otherAdmin.id}/status`)
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "INACTIVE" })
      .expect(200);
    expect((await prisma.user.findUnique({ where: { id: s.otherAdmin.id } }))!.status).toBe("INACTIVE");
  });

  it("404s unknown users and requires CSRF", async () => {
    const admin = await makeUser({ role: "ADMIN" });
    const { cookie, csrfToken } = await loginAs(admin.email);
    await request(app)
      .patch("/api/v1/admin/users/u_missing/status")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({ status: "INACTIVE" })
      .expect(404);
    await request(app)
      .patch(`/api/v1/admin/users/${admin.id}/status`)
      .set("Cookie", cookie)
      .send({ status: "INACTIVE" })
      .expect(403);
  });
});

/* --------------------------------------------------------------- audit feed */

describe("GET /admin/audit", () => {
  it("returns recent entries with a date and lowercase type/role", async () => {
    const s = await scenario();
    await loginAs(s.owner.email); // writes a "Logged in" entry

    const { cookie } = await loginAs(s.admin.email);
    const res = await request(app).get("/api/v1/admin/audit").set("Cookie", cookie);
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeGreaterThan(0);
    expect(res.body.total).toBeGreaterThanOrEqual(res.body.items.length);

    const entry = res.body.items.find(
      (l: { action: string; actorRole: string }) => l.action === "Logged in" && l.actorRole === "shop"
    );
    expect(entry).toBeTruthy();
    expect(entry.date).toBeTruthy();
    expect(entry.type).toBe("auth");

    const owner = await loginAs(s.owner.email);
    await request(app).get("/api/v1/admin/audit").set("Cookie", owner.cookie).expect(403);
  });
});

/* ---------------------------------------------------------- profile updates */

describe("PATCH /auth/me", () => {
  it("updates name, phone and email, audits and returns the public shape", async () => {
    const user = await makeUser({ role: "SHOP", name: "Old Name" });
    const { cookie, csrfToken } = await loginAs(user.email);

    const res = await request(app)
      .patch("/api/v1/auth/me")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({ name: "New Name", phone: "+255 765 111 999", email: "newname@shopcredit.co.tz" });
    expect(res.status).toBe(200);
    expect(res.body.user.name).toBe("New Name");
    expect(res.body.user.phone).toBe("+255765111999"); // compact form
    expect(res.body.user.email).toBe("newname@shopcredit.co.tz");
    expect(res.body.user).not.toHaveProperty("passwordHash");

    const stored = await prisma.user.findUnique({ where: { id: user.id } });
    expect(stored!.name).toBe("New Name");

    const log = await prisma.auditLog.findFirst({ where: { action: "Updated profile" } });
    expect(log).not.toBeNull();
  });

  it("toggles the notification preference", async () => {
    const user = await makeUser({ role: "CUSTOMER" });
    const { cookie, csrfToken } = await loginAs(user.email);

    const res = await request(app)
      .patch("/api/v1/auth/me")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({ notificationsEnabled: false });
    expect(res.status).toBe(200);
    expect(res.body.user.notificationsEnabled).toBe(false);
    expect((await prisma.user.findUnique({ where: { id: user.id } }))!.notificationsEnabled).toBe(false);
  });

  it("409s an email already used by another account", async () => {
    const taken = await makeUser({ role: "SHOP" });
    const user = await makeUser({ role: "ATTENDANT" });
    const { cookie, csrfToken } = await loginAs(user.email);

    const res = await request(app)
      .patch("/api/v1/auth/me")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({ email: taken.email });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/already in use/i);
  });

  it("accepts the same email back, validates input and needs CSRF", async () => {
    const user = await makeUser({ role: "SHOP" });
    const { cookie, csrfToken } = await loginAs(user.email);

    await request(app)
      .patch("/api/v1/auth/me")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({ email: user.email })
      .expect(200);

    await request(app)
      .patch("/api/v1/auth/me")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({ phone: "+1 555" })
      .expect(400);
    await request(app)
      .patch("/api/v1/auth/me")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({})
      .expect(400);
    await request(app).patch("/api/v1/auth/me").set("Cookie", cookie).send({ name: "No CSRF" }).expect(403);
    await request(app).patch("/api/v1/auth/me").send({ name: "Anonymous" }).expect(401);
  });
});

/* --------------------------------------------------------------- reminders */

describe("POST /accounts/:id/reminders", () => {
  it("creates a customer notification and an audit entry", async () => {
    const s = await scenario();
    const issued = await issueAccount(s);
    const { cookie, csrfToken } = await loginAs(s.owner.email);

    const res = await request(app)
      .post(`/api/v1/accounts/${issued.accountId}/reminders`)
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .set("X-Shop-Id", s.shop.id)
      .send({});
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);

    const notif = await prisma.notification.findFirst({
      where: { title: "Payment reminder", customerId: s.customer.id }
    });
    expect(notif).not.toBeNull();
    expect(notif!.audience).toBe("CUSTOMER");
    expect(notif!.type).toBe("WARNING");

    const log = await prisma.auditLog.findFirst({ where: { action: "Sent payment reminder" } });
    expect(log).not.toBeNull();
    expect(log!.shopId).toBe(s.shop.id);
  });

  it("refuses settled accounts and customers who opted out", async () => {
    const s = await scenario();
    const issued = await issueAccount(s);
    const { cookie, csrfToken } = await loginAs(s.owner.email);

    // Opt the portal customer out of notifications.
    await prisma.user.update({
      where: { id: s.portal.id },
      data: { notificationsEnabled: false }
    });
    await request(app)
      .post(`/api/v1/accounts/${issued.accountId}/reminders`)
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .set("X-Shop-Id", s.shop.id)
      .send({})
      .expect(400);

    await prisma.user.update({ where: { id: s.portal.id }, data: { notificationsEnabled: true } });
    await prisma.creditAccount.update({
      where: { id: issued.accountId },
      data: { status: "PAID", balance: 0 }
    });
    const res = await request(app)
      .post(`/api/v1/accounts/${issued.accountId}/reminders`)
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .set("X-Shop-Id", s.shop.id)
      .send({});
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/settled/i);
  });

  it("is shop-desk only: customer portal and anonymous are refused", async () => {
    const s = await scenario();
    const issued = await issueAccount(s);

    const portalSession = await loginAs(s.portal.email);
    await request(app)
      .post(`/api/v1/accounts/${issued.accountId}/reminders`)
      .set("Cookie", portalSession.cookie)
      .set("X-CSRF-Token", portalSession.csrfToken)
      .send({})
      .expect(403);

    await request(app).post(`/api/v1/accounts/${issued.accountId}/reminders`).send({}).expect(401);

    // Another tenant's owner cannot reach this account either.
    const strangerOwner = await makeUser({ role: "SHOP" });
    await makeShop(strangerOwner.id, { name: "Other Shop" });
    const stranger = await loginAs(strangerOwner.email);
    await request(app)
      .post(`/api/v1/accounts/${issued.accountId}/reminders`)
      .set("Cookie", stranger.cookie)
      .set("X-CSRF-Token", stranger.csrfToken)
      .send({})
      .expect(403);
  });

  it("requires CSRF", async () => {
    const s = await scenario();
    const issued = await issueAccount(s);
    const { cookie } = await loginAs(s.owner.email);
    await request(app)
      .post(`/api/v1/accounts/${issued.accountId}/reminders`)
      .set("Cookie", cookie)
      .set("X-Shop-Id", s.shop.id)
      .send({})
      .expect(403);
  });
});

/* ----------------------------------------------------------- credit limits */

describe("credit limit enforcement", () => {
  it("blocks submissions that would exceed the customer's limit", async () => {
    const s = await scenario(); // customer creditLimit = 1000
    const { cookie, csrfToken } = await loginAs(s.owner.email);
    const post = (body: ReturnType<typeof cashBody>) =>
      request(app)
        .post("/api/v1/applications")
        .set("Cookie", cookie)
        .set("X-CSRF-Token", csrfToken)
        .set("X-Shop-Id", s.shop.id)
        .send(body);

    await post(cashBody(s.customer.id, 900)).expect(201); // 900 <= 1000

    const over = await post(cashBody(s.customer.id, 200)); // 1100 > 1000
    expect(over.status).toBe(400);
    expect(over.body.error.message).toMatch(/credit limit/i);

    // Goods credit counts against the limit too.
    const goods = await request(app)
      .post("/api/v1/applications")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .set("X-Shop-Id", s.shop.id)
      .send({
        customerId: s.customer.id,
        type: "goods",
        items: [{ name: "Bike", qty: 1, unitPrice: 174 }],
        termMonths: 3,
        purpose: "Restock"
      });
    expect(goods.status).toBe(400);
    expect(goods.body.error.message).toMatch(/credit limit/i);
  });

  it("treats a limit of 0 as unlimited", async () => {
    const s = await scenario();
    await prisma.customer.update({ where: { id: s.customer.id }, data: { creditLimit: 0 } });
    const { cookie, csrfToken } = await loginAs(s.owner.email);
    await request(app)
      .post("/api/v1/applications")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .set("X-Shop-Id", s.shop.id)
      .send(cashBody(s.customer.id, 4000))
      .expect(201);
  });

  it("applies the shop maximum to goods credit as well as cash", async () => {
    const s = await scenario();
    await prisma.customer.update({ where: { id: s.customer.id }, data: { creditLimit: 0 } });
    const { cookie, csrfToken } = await loginAs(s.owner.email);
    const res = await request(app)
      .post("/api/v1/applications")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .set("X-Shop-Id", s.shop.id)
      .send({
        customerId: s.customer.id,
        type: "goods",
        items: [{ name: "Generator", qty: 100, unitPrice: 60 }], // 6000 > 5000
        termMonths: 3,
        purpose: "Restock"
      });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/maximum/i);
  });

  it("re-checks the limit when credit is issued", async () => {
    const s = await scenario(); // limit 1000, application 800
    const pending = await approvedApp(s, cashBody(s.customer.id, 800));

    // The shop lowers the limit after approval.
    await prisma.customer.update({ where: { id: s.customer.id }, data: { creditLimit: 100 } });

    const res = await request(app)
      .post(`/api/v1/applications/${pending.id}/issue`)
      .set("Cookie", pending.cookie)
      .set("X-CSRF-Token", pending.csrfToken)
      .set("X-Shop-Id", s.shop.id)
      .send({});
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/credit limit/i);
    expect(await prisma.creditAccount.count()).toBe(0);
  });
});

/* ------------------------------------------------- maintenance login gate */

describe("maintenance mode", () => {
  it("blocks non-admin sign-ins with 503 while admins stay through", async () => {
    const s = await scenario();
    await prisma.platformSetting.upsert({
      where: { key: "platform" },
      update: { value: { maintenanceMode: true } },
      create: { key: "platform", value: { maintenanceMode: true } }
    });

    const ownerTry = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: s.owner.email, password: "shopcredit" });
    expect(ownerTry.status).toBe(503);
    expect(ownerTry.body.error.message).toMatch(/maintenance/i);

    // Admin keeps access so the setting can be switched off again.
    await loginAs(s.admin.email);

    // The attempt is recorded in the audit trail.
    const log = await prisma.auditLog.findFirst({
      where: { action: "Blocked sign-in", detail: { contains: "maintenance" } }
    });
    expect(log).not.toBeNull();

    // Registration is blocked as well (matches the settings screen copy).
    await request(app)
      .post("/api/v1/auth/register/customer")
      .send({
        name: "New Person",
        phone: "+255765000111",
        email: "newperson@shopcredit.co.tz",
        address: "12 Test Street",
        occupation: "Trader",
        password: "shopcredit"
      })
      .expect(503);
  });
});

/* ----------------------------------------------------- failed sign-in audit */

describe("sign-in auditing", () => {
  it("records wrong-password attempts without revealing the account", async () => {
    const user = await makeUser({ role: "SHOP", name: "Victim Owner" });
    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: user.email, password: "wrongpass123" });
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe("Email or password is incorrect.");

    const log = await prisma.auditLog.findFirst({ where: { action: "Failed sign-in" } });
    expect(log).not.toBeNull();
    expect(log!.actorId).toBe(user.id);
    expect(log!.type).toBe("AUTH");

    // Unknown emails stay silent (no enumeration).
    await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "ghost@shopcredit.co.tz", password: "whatever123" })
      .expect(401);
    expect(await prisma.auditLog.count()).toBe(1);
  });
});

/* ------------------------------------------- single-origin static hosting */

describe("static frontend served by the API", () => {
  it("serves the home page with a CSP that allows the CDN assets", async () => {
    const res = await request(app).get("/");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/html");
    expect(res.text).toContain("<title>");

    const csp = res.headers["content-security-policy"] as string;
    expect(csp).toContain("https://cdn.jsdelivr.net");
    expect(csp).toContain("https://cdnjs.cloudflare.com");
    expect(csp).toContain("https://fonts.googleapis.com");
  });

  it("serves console pages, assets and root icons", async () => {
    await request(app).get("/login.html").expect(200);
    await request(app).get("/shop/dashboard.html").expect(200);
    await request(app).get("/admin/users.html").expect(200);
    await request(app).get("/assets/js/core/api.js").expect(200);
    await request(app).get("/favicon.ico").expect(200);
    await request(app).get("/robots.txt").expect(200);
  });

  it("keeps backend sources, dotfiles and other non-web folders unreachable", async () => {
    for (const path of [
      "/backend/.env",
      "/backend/src/app.ts",
      "/backend/package.json",
      "/.git/config",
      "/.gitignore",
      "/render.yaml",
      "/docs/BACKUPS.md",
      "/scripts/backup.sh"
    ]) {
      const res = await request(app).get(path);
      expect(res.status, `${path} must not be served`).toBe(404);
      expect(res.text).not.toContain("DATABASE_URL");
      expect(res.text).not.toContain("passwordHash");
    }
  });

  it("still answers unknown API routes with JSON, not an HTML page", async () => {
    const res = await request(app).get("/api/v1/no-such-route");
    expect(res.status).toBe(404);
    expect(res.headers["content-type"]).toContain("application/json");
    expect(res.body.error.message).toBe("Resource not found");
  });

  it("shows the designed 404 page for missing marketing pages", async () => {
    const res = await request(app).get("/definitely-not-a-page.html");
    expect(res.status).toBe(404);
    expect(res.headers["content-type"]).toContain("text/html");
    expect(res.text).toContain("<title>");
  });
});

/* --------------------------------------------- concurrent repayment lock */

describe("concurrent repayments", () => {
  it("serialises two simultaneous payments so the balance cannot go negative", async () => {
    const s = await scenario();
    // Cash 800 at 12% for 2 months -> total payable 816.00
    const issued = await issueAccount(s, cashBody(s.customer.id, 800));
    const { cookie, csrfToken } = await loginAs(s.owner.email);

    const pay = (amount: number) =>
      request(app)
        .post(`/api/v1/accounts/${issued.accountId}/payments`)
        .set("Cookie", cookie)
        .set("X-CSRF-Token", csrfToken)
        .set("X-Shop-Id", "")
        .send({ amount, method: "cash" });

    const results = await Promise.all([pay(600), pay(600)]);
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 400]);

    const failed = results.find((r) => r.status === 400)!;
    expect(failed.body.error.message).toMatch(/outstanding balance/i);

    const account = await prisma.creditAccount.findUnique({ where: { id: issued.accountId } });
    expect(account!.amountPaid.toFixed(2)).toBe("600.00");
    expect(account!.balance.toFixed(2)).toBe("216.00");
    expect(await prisma.payment.count({ where: { accountId: issued.accountId } })).toBe(1);
  });
});
