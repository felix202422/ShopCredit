import { Request } from "express";
import { z } from "zod";
import { Prisma, UserStatus } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { HttpError } from "../../middleware/errorHandler";
import { audit } from "../../lib/audit";
import { emailSchema } from "../../lib/validation";

/* ------------------------------------------------------ platform settings */

const SETTINGS_KEY = "platform";

/** Mirrors the defaults the settings screen renders when nothing is stored. */
export const platformDefaults = {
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
};

export type PlatformSettings = typeof platformDefaults;

export const platformSettingsSchema = z.object({
  name: z.string().trim().min(2, "Enter a platform name.").max(80, "Name is too long."),
  supportEmail: emailSchema,
  supportPhone: z.string().trim().min(5, "Enter a support phone number.").max(30, "Phone is too long."),
  defaultRate: z.coerce.number().min(0, "Rate cannot be negative.").max(40, "Rate looks too high."),
  maxCreditLimit: z.coerce.number().min(0, "Limit cannot be negative.").max(1e12, "Limit looks too high."),
  currency: z.string().trim().min(3).max(10).optional(),
  timezone: z.string().trim().min(2, "Choose a reporting timezone.").max(60),
  allowRegistrations: z.boolean(),
  requireShopApproval: z.boolean(),
  maintenanceMode: z.boolean()
});

export type PlatformSettingsInput = z.infer<typeof platformSettingsSchema>;

export async function getPlatformSettings(): Promise<{ settings: PlatformSettings }> {
  const row = await prisma.platformSetting.findUnique({ where: { key: SETTINGS_KEY } });
  const stored = (row?.value ?? {}) as Record<string, unknown>;
  return { settings: { ...platformDefaults, ...stored } as PlatformSettings };
}

export async function updatePlatformSettings(input: PlatformSettingsInput, req: Request) {
  const merged: PlatformSettings = {
    ...platformDefaults,
    ...input,
    currency: input.currency ?? platformDefaults.currency
  };

  await prisma.platformSetting.upsert({
    where: { key: SETTINGS_KEY },
    update: { value: merged as Prisma.InputJsonObject },
    create: { key: SETTINGS_KEY, value: merged as Prisma.InputJsonObject }
  });

  await audit({
    actorId: req.auth!.user.id,
    actorName: req.auth!.user.name,
    actorRole: req.auth!.user.role,
    action: "Updated platform settings",
    detail: `Registrations ${merged.allowRegistrations ? "allowed" : "blocked"}, shop approval ${
      merged.requireShopApproval ? "required" : "not required"
    }, maintenance ${merged.maintenanceMode ? "on" : "off"}.`,
    type: "SETTINGS"
  });

  return { settings: merged };
}

/* ------------------------------------------------------------- user admin */

type UserWithMemberships = Prisma.UserGetPayload<{
  include: { memberships: { where: { status: "ACTIVE" }; select: { shopId: true } } };
}>;

/** Store shape expected by the admin users screen (lowercase role/status). */
function userShape(u: UserWithMemberships) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    phone: u.phone,
    role: String(u.role).toLowerCase(),
    status: String(u.status).toLowerCase(),
    shopId: u.memberships[0]?.shopId ?? null,
    lastActive: u.lastActiveAt,
    joinedAt: u.createdAt
  };
}

export async function listUsers() {
  const users = await prisma.user.findMany({
    orderBy: { createdAt: "asc" },
    include: { memberships: { where: { status: "ACTIVE" }, select: { shopId: true } } }
  });
  return { items: users.map(userShape), total: users.length };
}

export async function setUserStatus(
  id: string,
  status: "ACTIVE" | "INACTIVE",
  req: Request
) {
  const target = await prisma.user.findUnique({
    where: { id },
    include: { memberships: { where: { status: "ACTIVE" }, select: { shopId: true } } }
  });
  if (!target) throw new HttpError(404, "User not found.");
  if (id === req.auth!.user.id) {
    throw new HttpError(400, "You cannot change your own account status.");
  }
  if (target.role === "ADMIN" && status === "INACTIVE") {
    const activeAdmins = await prisma.user.count({
      where: { role: "ADMIN", status: "ACTIVE" }
    });
    if (activeAdmins <= 1) {
      throw new HttpError(400, "This is the last active administrator.");
    }
  }

  await prisma.user.update({ where: { id }, data: { status: status as UserStatus } });
  if (status === "INACTIVE") {
    // Cut live sessions immediately - a deactivation must not leave the door open.
    await prisma.session.deleteMany({ where: { userId: id } });
  }

  await audit({
    actorId: req.auth!.user.id,
    actorName: req.auth!.user.name,
    actorRole: req.auth!.user.role,
    action: status === "INACTIVE" ? "Deactivated user" : "Reactivated user",
    detail: `${target.name} (${target.email}) ${status === "INACTIVE" ? "can no longer sign in" : "can sign in again"}.`,
    type: "USER"
  });

  return { user: userShape(target) };
}

/* ------------------------------------------------------------ audit trail */

export async function listAuditLogs() {
  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 300,
      select: {
        id: true,
        actorName: true,
        actorRole: true,
        action: true,
        detail: true,
        type: true,
        shopId: true,
        createdAt: true
      }
    }),
    prisma.auditLog.count()
  ]);

  return {
    items: rows.map((r) => ({
      id: r.id,
      date: r.createdAt,
      actorName: r.actorName,
      actorRole: String(r.actorRole).toLowerCase(),
      action: r.action,
      detail: r.detail,
      type: String(r.type).toLowerCase(),
      shopId: r.shopId
    })),
    total
  };
}
