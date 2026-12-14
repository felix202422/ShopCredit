import { prisma } from "../config/prisma";

/** Writes an audit-log entry; failures are logged, never break the operation. */
export async function audit(entry: {
  actorId?: string | null;
  actorName: string;
  actorRole: string;
  action: string;
  detail?: string;
  type?: "AUTH" | "SHOP" | "CUSTOMER" | "APPLICATION" | "ACCOUNT" | "REPAYMENT" | "USER" | "SETTINGS" | "SYSTEM";
  shopId?: string | null;
}): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: entry.actorId ?? null,
        actorName: entry.actorName,
        actorRole: entry.actorRole,
        action: entry.action,
        detail: entry.detail ?? null,
        type: entry.type ?? "AUTH",
        shopId: entry.shopId ?? null
      }
    });
  } catch (err) {
    console.error("[audit] failed to write log entry:", err);
  }
}
