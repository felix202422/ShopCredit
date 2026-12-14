import { Request } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { HttpError } from "../../middleware/errorHandler";
import { NotificationListQuery } from "./notifications.schemas";

function notificationShape(notification: {
  id: string;
  audience: string;
  shopId: string | null;
  title: string;
  body: string;
  type: string;
  icon: string | null;
  href: string | null;
  read: boolean;
  createdAt: Date;
}) {
  return {
    id: notification.id,
    audience: notification.audience,
    shopId: notification.shopId,
    title: notification.title,
    body: notification.body,
    type: notification.type,
    icon: notification.icon,
    href: notification.href,
    read: notification.read,
    createdAt: notification.createdAt
  };
}

async function scopeWhere(req: Request): Promise<Prisma.NotificationWhereInput> {
  const { id, role } = req.auth!.user;
  if (role === "ADMIN") {
    return { OR: [{ audience: "ADMIN" }, { userId: id }] };
  }
  if (role === "SHOP" || role === "ATTENDANT") {
    if (!req.shopId) throw new HttpError(403, "You are not linked to an active shop.");
    return { OR: [{ audience: "SHOP", shopId: req.shopId }, { userId: id }] };
  }

  const customer = await prisma.customer.findUnique({
    where: { userId: id },
    select: { id: true }
  });
  if (!customer) throw new HttpError(404, "Customer profile not found.");
  return { OR: [{ audience: "CUSTOMER", customerId: customer.id }, { userId: id }] };
}

export async function listNotifications(query: NotificationListQuery, req: Request) {
  const scope = await scopeWhere(req);
  const where: Prisma.NotificationWhereInput = {
    ...scope,
    ...(query.unreadOnly ? { read: false } : {})
  };
  const [items, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (query.page - 1) * query.limit,
      take: query.limit
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { ...scope, read: false } })
  ]);

  return {
    items: items.map(notificationShape),
    total,
    page: query.page,
    limit: query.limit,
    unreadCount
  };
}

export async function markNotificationRead(id: string, req: Request) {
  const scope = await scopeWhere(req);
  const notification = await prisma.notification.findFirst({ where: { ...scope, id } });
  if (!notification) throw new HttpError(404, "Notification not found.");
  const updated = await prisma.notification.update({ where: { id }, data: { read: true } });
  return { notification: notificationShape(updated) };
}

export async function markAllNotificationsRead(req: Request) {
  const scope = await scopeWhere(req);
  const result = await prisma.notification.updateMany({
    where: { ...scope, read: false },
    data: { read: true }
  });
  return { updated: result.count };
}
