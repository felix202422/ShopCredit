/* ---------------------------------------------------------------------------
   Phase 2 - authentication & permissions
   Registration, login/logout, server-side sessions, CSRF, origin checks,
   password reset, role and shop-level access control.
   --------------------------------------------------------------------------- */
import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { prisma } from "../src/config/prisma";
import { randomToken, sha256 } from "../src/lib/tokens";
import {
  requireRole,
  requireSameOrigin,
  requireShopAccess,
  SESSION_COOKIE
} from "../src/middleware/auth";
import { app, loginAs, makeUser, resetDb, uniqEmail } from "./helpers";

const shopPayload = () => ({
  ownerName: "Jane Owner",
  shopName: "Test General Store",
  category: "Groceries & household",
  city: "Ilala, Dar es Salaam",
  email: uniqEmail(),
  phone: "+255 765 111 222",
  address: "5 Test Road",
  password: "shopcredit"
});

const customerPayload = () => ({
  name: "John Customer",
  phone: "+255 765 333 444",
  email: uniqEmail(),
  address: "9 Home Street",
  occupation: "Teacher",
  password: "shopcredit"
});

beforeEach(resetDb);

/* ============================================================== registration */

describe("POST /auth/register/shop", () => {
  it("creates owner user + pending shop + membership + settings atomically", async () => {
    const payload = shopPayload();
    const res = await request(app).post("/api/v1/auth/register/shop").send(payload);

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe("SHOP");
    expect(res.body.shop.status).toBe("PENDING");
    expect(res.body.shop.pendingApproval).toBe(true);

    const user = await prisma.user.findUnique({ where: { email: payload.email } });
    expect(user).not.toBeNull();
    expect(user!.passwordHash).not.toBe("shopcredit"); // hashed, never plain

    const shop = await prisma.shop.findUnique({ where: { id: res.body.shop.id } });
    expect(shop!.ownerId).toBe(user!.id);

    const membership = await prisma.shopMembership.findFirst({
      where: { shopId: shop!.id, userId: user!.id }
    });
    expect(membership!.role).toBe("SHOP");

    const settings = await prisma.shopSetting.findUnique({ where: { shopId: shop!.id } });
    expect(settings).not.toBeNull();

    const audit = await prisma.auditLog.findFirst({ where: { action: "Registered shop" } });
    expect(audit).not.toBeNull();
  });

  it("rejects a duplicate email with 409", async () => {
    const payload = shopPayload();
    await request(app).post("/api/v1/auth/register/shop").send(payload).expect(201);
    const res = await request(app).post("/api/v1/auth/register/shop").send(payload);
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/already exists/i);
  });

  it("validates email, phone and password shape with 400", async () => {
    const bad1 = { ...shopPayload(), email: "not-an-email" };
    const bad2 = { ...shopPayload(), phone: "+12345" };
    const bad3 = { ...shopPayload(), password: "12345678" }; // no letter
    await request(app).post("/api/v1/auth/register/shop").send(bad1).expect(400);
    await request(app).post("/api/v1/auth/register/shop").send(bad2).expect(400);
    await request(app).post("/api/v1/auth/register/shop").send(bad3).expect(400);
    expect(await prisma.user.count()).toBe(0); // nothing partially created
  });

  it("honours platform registration switches", async () => {
    await prisma.platformSetting.create({
      data: { key: "platform", value: { allowRegistrations: false } }
    });
    const res = await request(app).post("/api/v1/auth/register/shop").send(shopPayload());
    expect(res.status).toBe(403);

    await prisma.platformSetting.update({
      where: { key: "platform" },
      data: { value: { allowRegistrations: true, maintenanceMode: true } }
    });
    const res2 = await request(app).post("/api/v1/auth/register/shop").send(shopPayload());
    expect(res2.status).toBe(503);
  });
});

describe("POST /auth/register/customer", () => {
  it("creates an active customer portal account", async () => {
    const payload = customerPayload();
    const res = await request(app).post("/api/v1/auth/register/customer").send(payload);
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe("CUSTOMER");
    expect(res.body.user.status).toBe("ACTIVE");
    expect(res.body.user.passwordHash).toBeUndefined();

    const login = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: payload.email, password: payload.password });
    expect(login.status).toBe(200);
  });

  it("rejects duplicate email with 409", async () => {
    const payload = customerPayload();
    await request(app).post("/api/v1/auth/register/customer").send(payload).expect(201);
    await request(app).post("/api/v1/auth/register/customer").send(payload).expect(409);
  });
});

/* ==================================================================== login */

describe("POST /auth/login", () => {
  it("returns the user + CSRF token and sets an HTTP-only session cookie", async () => {
    const user = await makeUser({ role: "SHOP" });
    const { res, csrfToken } = await loginAs(user.email);

    expect(res.body.user.email).toBe(user.email);
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(typeof csrfToken).toBe("string");
    expect(csrfToken.length).toBeGreaterThanOrEqual(32);

    const setCookie = (res.headers["set-cookie"] as string[]).join(";");
    expect(setCookie).toContain(`${SESSION_COOKIE}=`);
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");
    expect(setCookie).toContain("Path=/");

    // Session persisted with only the hash of the token.
    const sessions = await prisma.session.findMany();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].tokenHash).not.toContain(res.body.csrfToken);

    // Audit trail written.
    const audit = await prisma.auditLog.findFirst({ where: { action: "Logged in" } });
    expect(audit).not.toBeNull();
  });

  it("rejects wrong password and unknown email with the same 401 message", async () => {
    const user = await makeUser();
    const wrongPw = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: user.email, password: "wrong-password" });
    const unknown = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: uniqEmail(), password: "whatever123" });

    expect(wrongPw.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrongPw.body.error.message).toBe(unknown.body.error.message);
    expect(await prisma.session.count()).toBe(0); // no session on failure
  });

  it("blocks inactive accounts with 403", async () => {
    const user = await makeUser({ status: "INACTIVE" });
    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: user.email, password: "shopcredit" });
    expect(res.status).toBe(403);
    expect(res.body.error.message).toMatch(/not active/i);
    expect(await prisma.session.count()).toBe(0);
  });

  it("rejects malformed bodies with 400", async () => {
    await request(app).post("/api/v1/auth/login").send({ email: "nope" }).expect(400);
  });
});

/* ================================================== session & /me & logout */

describe("GET /auth/me", () => {
  it("401s without a session cookie", async () => {
    await request(app).get("/api/v1/auth/me").expect(401);
  });

  it("returns profile + shop memberships with a valid session", async () => {
    const owner = await makeUser({ role: "SHOP" });
    const shop = await prisma.shop.create({
      data: {
        name: "Member Shop",
        category: "Groceries",
        ownerId: owner.id,
        phone: "+255765000111",
        email: uniqEmail(),
        address: "1 Road",
        city: "Dar es Salaam"
      }
    });
    await prisma.shopMembership.create({
      data: { shopId: shop.id, userId: owner.id, role: "SHOP", status: "ACTIVE" }
    });

    const { cookie, csrfToken } = await loginAs(owner.email);
    const res = await request(app).get("/api/v1/auth/me").set("Cookie", cookie);

    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(owner.id);
    expect(res.body.shops).toHaveLength(1);
    expect(res.body.shops[0].shopId).toBe(shop.id);
    expect(res.body.shops[0].name).toBe("Member Shop");
    expect(res.body.csrfToken).toBe(csrfToken);
  });

  it("clears expired sessions and 401s", async () => {
    const user = await makeUser();
    const token = randomToken(32);
    await prisma.session.create({
      data: {
        tokenHash: sha256(token),
        csrfToken: randomToken(32),
        userId: user.id,
        expiresAt: new Date(Date.now() - 1000)
      }
    });

    const res = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", `${SESSION_COOKIE}=${token}`);
    expect(res.status).toBe(401);
    expect(await prisma.session.count()).toBe(0); // expired row purged
  });

  it("refuses sessions of suspended users", async () => {
    const user = await makeUser();
    const { cookie } = await loginAs(user.email);
    await prisma.user.update({ where: { id: user.id }, data: { status: "SUSPENDED" } });

    const res = await request(app).get("/api/v1/auth/me").set("Cookie", cookie);
    expect(res.status).toBe(401);
    expect(await prisma.session.count()).toBe(0);
  });
});

describe("POST /auth/logout", () => {
  it("requires CSRF and invalidates the session", async () => {
    const user = await makeUser();
    const { cookie, csrfToken } = await loginAs(user.email);

    // No CSRF token -> 403, still signed in.
    await request(app).post("/api/v1/auth/logout").set("Cookie", cookie).expect(403);
    await request(app).get("/api/v1/auth/me").set("Cookie", cookie).expect(200);

    // Wrong CSRF token -> 403.
    await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", "nope")
      .expect(403);

    // Correct CSRF token -> 200 and the session is gone.
    const res = await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken);
    expect(res.status).toBe(200);
    expect(await prisma.session.count()).toBe(0);
    await request(app).get("/api/v1/auth/me").set("Cookie", cookie).expect(401);
  });

  it("401s when signed out", async () => {
    await request(app).post("/api/v1/auth/logout").expect(401);
  });
});

/* ================================================= CSRF & origin protection */

describe("CSRF protection", () => {
  it("rejects state-changing requests without or with a wrong token", async () => {
    const user = await makeUser();
    const { cookie, csrfToken } = await loginAs(user.email);

    await request(app)
      .post("/api/v1/auth/change-password")
      .set("Cookie", cookie)
      .send({ currentPassword: "shopcredit", newPassword: "newpassword1" })
      .expect(403);

    await request(app)
      .post("/api/v1/auth/change-password")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", "wrong")
      .send({ currentPassword: "shopcredit", newPassword: "newpassword1" })
      .expect(403);

    // Correct token gets past CSRF (fails later on a wrong current password).
    const res = await request(app)
      .post("/api/v1/auth/change-password")
      .set("Cookie", cookie)
      .set("X-CSRF-Token", csrfToken)
      .send({ currentPassword: "not-my-password", newPassword: "newpassword1" });
    expect(res.status).toBe(400);
  });
});

describe("Origin allow-list", () => {
  it("rejects state-changing requests from untrusted origins", async () => {
    const res = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", "http://evil.example")
      .send({ email: "a@b.co", password: "whatever1" });
    expect(res.status).toBe(403);
    expect(res.body.error.message).toMatch(/origin/i);
  });

  it("allows the configured frontend origin", async () => {
    const user = await makeUser();
    await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", "http://127.0.0.1:4193")
      .send({ email: user.email, password: "shopcredit" })
      .expect(200);
  });

  it("allows a request whose Origin matches its own Host (unit)", () => {
    const req = {
      method: "POST",
      protocol: "http",
      get(name: string) {
        const h = name.toLowerCase();
        if (h === "origin") return "http://myhost:1234";
        if (h === "host") return "myhost:1234";
        return undefined;
      }
    } as never;
    const res = mockRes();
    let next = false;
    requireSameOrigin(req, res as never, () => (next = true));
    expect(next).toBe(true);
  });

  it("rejects a foreign Origin even when a Host is present (unit)", () => {
    const req = {
      method: "POST",
      protocol: "http",
      get(name: string) {
        const h = name.toLowerCase();
        if (h === "origin") return "http://attacker.test";
        if (h === "host") return "myhost:1234";
        return undefined;
      }
    } as never;
    const res = mockRes();
    let next = false;
    requireSameOrigin(req, res as never, () => (next = true));
    expect(next).toBe(false);
    expect(res.statusCode).toBe(403);
  });

  it("does not apply to GET requests", async () => {
    await request(app)
      .get("/api/v1/health")
      .set("Origin", "http://evil.example")
      .expect(200);
  });
});

/* =============================================================== passwords */

describe("POST /auth/change-password", () => {
  it("verifies the current password, keeps this session, kills the others", async () => {
    const user = await makeUser();
    const session1 = await loginAs(user.email);
    const session2 = await loginAs(user.email);

    // Wrong current password -> 400.
    await request(app)
      .post("/api/v1/auth/change-password")
      .set("Cookie", session1.cookie)
      .set("X-CSRF-Token", session1.csrfToken)
      .send({ currentPassword: "wrong-password", newPassword: "brandnew123" })
      .expect(400);

    // Correct change -> 200.
    const res = await request(app)
      .post("/api/v1/auth/change-password")
      .set("Cookie", session1.cookie)
      .set("X-CSRF-Token", session1.csrfToken)
      .send({ currentPassword: "shopcredit", newPassword: "brandnew123" });
    expect(res.status).toBe(200);

    // Caller stays signed in; the other session is invalidated.
    await request(app).get("/api/v1/auth/me").set("Cookie", session1.cookie).expect(200);
    await request(app).get("/api/v1/auth/me").set("Cookie", session2.cookie).expect(401);

    // Old password no longer works, new one does.
    await request(app)
      .post("/api/v1/auth/login")
      .send({ email: user.email, password: "shopcredit" })
      .expect(401);
    await request(app)
      .post("/api/v1/auth/login")
      .send({ email: user.email, password: "brandnew123" })
      .expect(200);
  });
});

describe("POST /auth/forgot-password + reset-password", () => {
  it("is quiet for unknown emails and issues a single-use token otherwise", async () => {
    const unknown = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: uniqEmail() });
    expect(unknown.status).toBe(200);
    expect(unknown.body.devToken).toBeUndefined();

    const user = await makeUser();
    const forgot = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: user.email });
    expect(forgot.status).toBe(200);
    expect(typeof forgot.body.devToken).toBe("string");

    // Only the hash is stored.
    const stored = await prisma.user.findUnique({ where: { id: user.id } });
    expect(stored!.resetTokenHash).toBe(sha256(forgot.body.devToken));
    expect(stored!.resetTokenHash).not.toBe(forgot.body.devToken);

    // Reset works once...
    const reset = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ token: forgot.body.devToken, newPassword: "resetpass123" });
    expect(reset.status).toBe(200);

    // ...then the token is consumed.
    const replay = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ token: forgot.body.devToken, newPassword: "anotherpass123" });
    expect(replay.status).toBe(400);

    // New password signs in; token fields cleared.
    await request(app)
      .post("/api/v1/auth/login")
      .send({ email: user.email, password: "resetpass123" })
      .expect(200);
    const after = await prisma.user.findUnique({ where: { id: user.id } });
    expect(after!.resetTokenHash).toBeNull();
    expect(after!.resetTokenExpiresAt).toBeNull();
  });

  it("rejects expired tokens", async () => {
    const user = await makeUser();
    const token = randomToken(32);
    await prisma.user.update({
      where: { id: user.id },
      data: { resetTokenHash: sha256(token), resetTokenExpiresAt: new Date(Date.now() - 1000) }
    });

    const res = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ token, newPassword: "resetpass123" });
    expect(res.status).toBe(400);
  });

  it("signs out every session after a reset", async () => {
    const user = await makeUser();
    const { cookie } = await loginAs(user.email);
    const forgot = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: user.email });

    await request(app)
      .post("/api/v1/auth/reset-password")
      .send({ token: forgot.body.devToken, newPassword: "resetpass123" })
      .expect(200);

    await request(app).get("/api/v1/auth/me").set("Cookie", cookie).expect(401);
  });
});

/* =================================================== role permission checks */

function mockRes() {
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    }
  };
  return res;
}

describe("requireRole", () => {
  it("401s anonymous requests", () => {
    const res = mockRes();
    let next = false;
    requireRole("ADMIN")({} as never, res as never, () => (next = true));
    expect(next).toBe(false);
    expect(res.statusCode).toBe(401);
  });

  it("403s users without the required role", () => {
    const res = mockRes();
    let next = false;
    requireRole("ADMIN")(
      { auth: { user: { role: "SHOP" } } } as never,
      res as never,
      () => (next = true)
    );
    expect(next).toBe(false);
    expect(res.statusCode).toBe(403);
    expect((res.body as { error: { message: string } }).error.message).toMatch(/permission/i);
  });

  it("passes users with the required role", () => {
    const res = mockRes();
    let next = false;
    requireRole("ADMIN", "SHOP")(
      { auth: { user: { role: "ADMIN" } } } as never,
      res as never,
      () => (next = true)
    );
    expect(next).toBe(true);
  });
});

/* ============================================== shop-level tenant isolation */

describe("requireShopAccess", () => {
  async function makeShopWithOwner() {
    const owner = await makeUser({ role: "SHOP" });
    const shop = await prisma.shop.create({
      data: {
        name: "Scoped Shop",
        category: "Groceries",
        ownerId: owner.id,
        phone: "+255765000222",
        email: uniqEmail(),
        address: "2 Road",
        city: "Dar es Salaam"
      }
    });
    await prisma.shopMembership.create({
      data: {
        shopId: shop.id,
        userId: owner.id,
        role: "SHOP",
        status: "ACTIVE",
        permissions: { canIssueCredit: true }
      }
    });
    return { owner, shop };
  }

  function mockReq(auth: unknown, shopHeader?: string) {
    return {
      auth,
      get(name: string) {
        return name.toLowerCase() === "x-shop-id" ? shopHeader : undefined;
      }
    } as never;
  }

  it("scopes a shop user to their own shop", async () => {
    const { owner, shop } = await makeShopWithOwner();
    const res = mockRes();
    const req = mockReq({ user: { id: owner.id, role: "SHOP" } });
    let next = false;
    await requireShopAccess(req, res as never, () => (next = true));

    expect(next).toBe(true);
    expect((req as unknown as { shopId?: string }).shopId).toBe(shop.id);
    expect((req as unknown as { permissions?: Record<string, boolean> }).permissions).toEqual({
      canIssueCredit: true
    });
  });

  it("rejects a request naming a shop the user does not belong to", async () => {
    const { owner } = await makeShopWithOwner();
    const other = await makeShopWithOwner();
    const res = mockRes();
    const req = mockReq({ user: { id: owner.id, role: "SHOP" } }, other.shop.id);
    let next = false;
    await requireShopAccess(req, res as never, () => (next = true));

    expect(next).toBe(false);
    expect(res.statusCode).toBe(403);
    expect((res.body as { error: { message: string } }).error.message).toMatch(/access/i);
  });

  it("rejects users with no active membership", async () => {
    const loner = await makeUser({ role: "SHOP" });
    const res = mockRes();
    let next = false;
    await requireShopAccess(mockReq({ user: { id: loner.id, role: "SHOP" } }), res as never, () => (next = true));

    expect(next).toBe(false);
    expect(res.statusCode).toBe(403);
  });

  it("rejects inactive memberships", async () => {
    const { owner, shop } = await makeShopWithOwner();
    await prisma.shopMembership.updateMany({
      where: { shopId: shop.id, userId: owner.id },
      data: { status: "INACTIVE" }
    });
    const res = mockRes();
    let next = false;
    await requireShopAccess(mockReq({ user: { id: owner.id, role: "SHOP" } }), res as never, () => (next = true));
    expect(next).toBe(false);
    expect(res.statusCode).toBe(403);
  });

  it("gives admins platform scope (shopId null) without a header", async () => {
    const res = mockRes();
    const req = mockReq({ user: { id: "u_admin", role: "ADMIN" } });
    let next = false;
    await requireShopAccess(req, res as never, () => (next = true));
    expect(next).toBe(true);
    expect((req as unknown as { shopId?: string | null }).shopId).toBeNull();
  });

  it("401s anonymous requests", async () => {
    const res = mockRes();
    let next = false;
    await requireShopAccess(mockReq(undefined), res as never, () => (next = true));
    expect(next).toBe(false);
    expect(res.statusCode).toBe(401);
  });

  it("over HTTP: /me only ever returns the caller's own shops", async () => {
    const { owner, shop } = await makeShopWithOwner();
    const other = await makeShopWithOwner();
    const { cookie, csrfToken } = await loginAs(owner.email);

    // Sending another shop's id in the header must never widen what /me
    // returns (requireShopAccess itself is covered by the unit tests above).
    const own = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", cookie)
      .set("X-Shop-Id", shop.id);
    expect(own.status).toBe(200);
    expect(own.body.shops).toHaveLength(1);

    const spoofed = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", cookie)
      .set("X-Shop-Id", other.shop.id);
    expect(spoofed.status).toBe(200);
    expect(spoofed.body.shops.some((s: { shopId: string }) => s.shopId === other.shop.id)).toBe(false);
    expect(csrfToken).toBeTruthy();
  });
});
