import { Request, Response } from "express";
import { prisma } from "../../config/prisma";
import { env } from "../../config/env";
import { hashPassword, verifyPassword } from "../../lib/password";
import { randomToken, sha256 } from "../../lib/tokens";
import { audit } from "../../lib/audit";
import { SESSION_COOKIE } from "../../middleware/auth";
import { HttpError } from "../../middleware/errorHandler";
import {
  ChangePasswordInput,
  LoginInput,
  RegisterCustomerInput,
  RegisterShopInput,
  ResetPasswordInput,
  UpdateProfileInput
} from "./auth.schemas";

/** Service-level failure carrying an HTTP status (handled centrally). */
const ServiceError = HttpError;

const SESSION_TTL_MS = env.SESSION_TTL_HOURS * 60 * 60 * 1000;

/** Public shape of a user - never leaks passwordHash or reset tokens. */
function publicUser(user: {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: string;
  status: string;
  createdAt: Date;
  notificationsEnabled?: boolean;
}) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt,
    notificationsEnabled: user.notificationsEnabled ?? true
  };
}

/** Creates a server-side session, sets the HTTP-only cookie, returns the CSRF token. */
async function createSession(
  userId: string,
  req: Request,
  res: Response
): Promise<{ csrfToken: string }> {
  const token = randomToken(32);
  const csrfToken = randomToken(32);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await prisma.session.create({
    data: {
      tokenHash: sha256(token),
      csrfToken,
      userId,
      ip: req.ip ?? null,
      userAgent: (req.get("user-agent") ?? "").slice(0, 300) || null,
      expiresAt
    }
  });

  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProd,
    path: "/",
    maxAge: SESSION_TTL_MS
  });

  return { csrfToken };
}

/* ------------------------------------------------------------------ login */

export async function login(input: LoginInput, req: Request, res: Response) {
  const user = await prisma.user.findUnique({ where: { email: input.email } });

  // Same message for every failure - no account enumeration.
  const invalid = new ServiceError(401, "Email or password is incorrect.");

  if (!user) throw invalid;

  const ok = await verifyPassword(input.password, user.passwordHash);
  if (!ok) {
    // Record the attempt against the account so brute force shows up in the
    // audit trail (the response stays deliberately generic).
    await audit({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: "Failed sign-in",
      detail: `Incorrect password from ${req.ip ?? "unknown"}.`,
      type: "AUTH"
    });
    throw invalid;
  }

  if (user.status !== "ACTIVE") {
    await audit({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: "Blocked sign-in",
      detail: `Account status ${user.status} from ${req.ip ?? "unknown"}.`,
      type: "AUTH"
    });
    throw new ServiceError(403, "This account is not active. Contact the shop or platform administrator.");
  }

  // Maintenance mode blocks every non-administrator sign-in; administrators
  // keep access so the setting can be lifted again (matches the settings screen).
  const platform = await prisma.platformSetting.findUnique({ where: { key: "platform" } });
  const platformValue = (platform?.value ?? {}) as Record<string, unknown>;
  if (platformValue.maintenanceMode === true && user.role !== "ADMIN") {
    await audit({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: "Blocked sign-in",
      detail: `Platform maintenance from ${req.ip ?? "unknown"}.`,
      type: "AUTH"
    });
    throw new ServiceError(503, "ShopCredit is in maintenance. Please try again shortly.");
  }

  const { csrfToken } = await createSession(user.id, req, res);

  await prisma.user.update({ where: { id: user.id }, data: { lastActiveAt: new Date() } });
  await audit({
    actorId: user.id,
    actorName: user.name,
    actorRole: user.role,
    action: "Logged in",
    detail: `Signed in from ${req.ip ?? "unknown"}.`
  });

  return { user: publicUser(user), csrfToken };
}

/* ---------------------------------------------------------------- logout */

export async function logout(req: Request, res: Response): Promise<{ ok: true }> {
  const raw = req.cookies?.[SESSION_COOKIE];
  if (raw) {
    await prisma.session.deleteMany({ where: { tokenHash: sha256(raw) } });
  }
  if (req.auth) {
    await audit({
      actorId: req.auth.user.id,
      actorName: req.auth.user.name,
      actorRole: req.auth.user.role,
      action: "Logged out"
    });
  }
  res.clearCookie(SESSION_COOKIE, { path: "/" });
  return { ok: true };
}

/* --------------------------------------------------------------- register */

async function assertRegistrationAllowed(): Promise<void> {
  const settings = await prisma.platformSetting.findUnique({ where: { key: "platform" } });
  const value = (settings?.value ?? {}) as Record<string, unknown>;
  if (value.maintenanceMode === true) {
    throw new ServiceError(503, "Registration is temporarily unavailable for maintenance.");
  }
  if (value.allowRegistrations === false) {
    throw new ServiceError(403, "New registrations are currently disabled by the platform administrator.");
  }
}

async function assertEmailFree(email: string): Promise<void> {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new ServiceError(409, "An account with this email already exists. Sign in instead.");
  }
}

export async function registerShop(input: RegisterShopInput) {
  await assertRegistrationAllowed();
  await assertEmailFree(input.email);

  const settings = await prisma.platformSetting.findUnique({ where: { key: "platform" } });
  const value = (settings?.value ?? {}) as Record<string, unknown>;
  const requireApproval = value.requireShopApproval !== false; // default: require approval

  const passwordHash = await hashPassword(input.password);

  const result = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: input.email,
        passwordHash,
        name: input.ownerName,
        phone: input.phone,
        role: "SHOP",
        status: "ACTIVE"
      }
    });

    const shop = await tx.shop.create({
      data: {
        name: input.shopName,
        category: input.category,
        ownerId: user.id,
        phone: input.phone,
        email: input.email,
        address: input.address,
        city: input.city,
        description: `${input.shopName} joined ShopCredit to keep a clear, fair record of goods credit and cash loans.`,
        status: requireApproval ? "PENDING" : "ACTIVE",
        defaultRate: 12,
        maxLimit: 5000,
        minTerm: 1,
        maxTerm: 6
      }
    });

    await tx.shopMembership.create({
      data: { shopId: shop.id, userId: user.id, role: "SHOP", status: "ACTIVE" }
    });

    await tx.shopSetting.create({
      data: { shopId: shop.id, defaultRate: 12, maxLimit: 5000 }
    });

    await tx.auditLog.create({
      data: {
        actorId: user.id,
        actorName: user.name,
        actorRole: "SHOP",
        action: "Registered shop",
        detail: `New merchant workspace "${shop.name}" created via public registration.`,
        type: "SHOP",
        shopId: shop.id
      }
    });
    await tx.notification.create({
      data: {
        audience: "ADMIN",
        title: "New shop registered",
        body: `${shop.name} completed onboarding and joined the platform.`,
        type: "INFO",
        icon: "fa-store",
        href: `admin/shops.html?id=${shop.id}`
      }
    });

    return { user, shop };
  });

  return {
    user: publicUser(result.user),
    shop: {
      id: result.shop.id,
      name: result.shop.name,
      status: result.shop.status,
      pendingApproval: result.shop.status === "PENDING"
    }
  };
}

export async function registerCustomer(input: RegisterCustomerInput) {
  await assertRegistrationAllowed();
  await assertEmailFree(input.email);

  const passwordHash = await hashPassword(input.password);

  const user = await prisma.user.create({
    data: {
      email: input.email,
      passwordHash,
      name: input.name,
      phone: input.phone,
      role: "CUSTOMER",
      status: "ACTIVE"
    }
  });

  // Profile details (address, occupation, national ID) attach to a shop's
  // customer record when the customer first transacts with a shop (Phase 3+).

  await audit({
    actorId: user.id,
    actorName: user.name,
    actorRole: "CUSTOMER",
    action: "Registered customer account",
    detail: "Customer portal account created via public registration.",
    type: "CUSTOMER"
  });

  return { user: publicUser(user) };
}

/* -------------------------------------------------------- password mgmt */

export async function changePassword(
  userId: string,
  currentSessionId: string,
  input: ChangePasswordInput
) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new ServiceError(401, "Sign in to continue.");

  const ok = await verifyPassword(input.currentPassword, user.passwordHash);
  if (!ok) throw new ServiceError(400, "Your current password is incorrect.");

  const passwordHash = await hashPassword(input.newPassword);
  await prisma.user.update({ where: { id: userId }, data: { passwordHash } });

  // Every OTHER session is invalidated; the caller stays signed in.
  await prisma.session.deleteMany({
    where: { userId, id: { not: currentSessionId } }
  });

  await audit({
    actorId: user.id,
    actorName: user.name,
    actorRole: user.role,
    action: "Changed password",
    detail: "Password updated; all other sessions were signed out."
  });

  return { ok: true as const };
}

export async function forgotPassword(email: string): Promise<{ ok: true; devToken?: string }> {
  const user = await prisma.user.findUnique({ where: { email } });

  // Always answer the same way - do not reveal whether the account exists.
  if (!user || user.status !== "ACTIVE") return { ok: true };

  const token = randomToken(32);
  await prisma.user.update({
    where: { id: user.id },
    data: {
      resetTokenHash: sha256(token),
      resetTokenExpiresAt: new Date(Date.now() + env.RESET_TOKEN_TTL_MINUTES * 60 * 1000)
    }
  });

  await audit({
    actorId: user.id,
    actorName: user.name,
    actorRole: user.role,
    action: "Requested password reset",
    detail: "A 15-minute reset token was issued."
  });

  // No email service in v1: the token is only echoed back when DEV_RESET_TOKENS
  // is explicitly enabled (local development / tests). Production always answers
  // the same neutral way - delivery needs an email provider (Phase 8+).
  if (env.devResetTokens) return { ok: true, devToken: token };
  return { ok: true };
}

export async function resetPassword(input: ResetPasswordInput): Promise<{ ok: true }> {
  const user = await prisma.user.findUnique({ where: { resetTokenHash: sha256(input.token) } });

  if (!user || !user.resetTokenExpiresAt || user.resetTokenExpiresAt < new Date()) {
    throw new ServiceError(400, "This reset link is invalid or has expired. Request a new one.");
  }

  const passwordHash = await hashPassword(input.newPassword);
  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash,
      resetTokenHash: null,
      resetTokenExpiresAt: null
    }
  });

  // A reset signs out every device.
  await prisma.session.deleteMany({ where: { userId: user.id } });

  await audit({
    actorId: user.id,
    actorName: user.name,
    actorRole: user.role,
    action: "Reset password",
    detail: "Password reset via email token; all sessions were signed out."
  });

  return { ok: true };
}

/* -------------------------------------------------------------------- me */

export async function me(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      memberships: { where: { status: "ACTIVE" }, include: { shop: { select: { id: true, name: true, status: true } } } },
      customerProfile: { select: { id: true, shopId: true } }
    }
  });
  if (!user) throw new ServiceError(401, "Sign in to continue.");

  return {
    user: publicUser(user),
    shops: user.memberships.map((m) => ({
      shopId: m.shopId,
      role: m.role,
      name: m.shop.name,
      status: m.shop.status,
      permissions: (m.permissions as Record<string, boolean> | null) ?? null
    })),
    customerId: user.customerProfile?.id ?? null
  };
}

/* -------------------------------------------------------- profile edits */

/** Self-service profile update: contact details + notification preference. */
export async function updateProfile(userId: string, input: UpdateProfileInput) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new ServiceError(401, "Sign in to continue.");

  const data: {
    name?: string;
    phone?: string | null;
    email?: string;
    notificationsEnabled?: boolean;
  } = {};
  const changed: string[] = [];

  if (input.name !== undefined && input.name !== user.name) {
    data.name = input.name;
    changed.push("name");
  }
  if (input.phone !== undefined) {
    const phone = input.phone === "" ? null : input.phone;
    if (phone !== user.phone) {
      data.phone = phone;
      changed.push("phone");
    }
  }
  if (input.email !== undefined && input.email !== user.email) {
    const existing = await prisma.user.findUnique({ where: { email: input.email } });
    if (existing && existing.id !== userId) {
      throw new ServiceError(409, "That email address is already in use.");
    }
    data.email = input.email;
    changed.push("email");
  }
  if (
    input.notificationsEnabled !== undefined &&
    input.notificationsEnabled !== user.notificationsEnabled
  ) {
    data.notificationsEnabled = input.notificationsEnabled;
    changed.push("notification preference");
  }

  if (Object.keys(data).length === 0) return { user: publicUser(user) };

  const updated = await prisma.user.update({ where: { id: userId }, data });

  await audit({
    actorId: user.id,
    actorName: updated.name,
    actorRole: user.role,
    action: "Updated profile",
    detail: `Changed ${changed.join(", ")}.`,
    type: "USER"
  });

  return { user: publicUser(updated) };
}
