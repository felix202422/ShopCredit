import { Request } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { HttpError } from "../../middleware/errorHandler";
import { money } from "../../lib/validation";
import { ReceiptListQuery } from "./receipts.schemas";

const receiptInclude = {
  payment: { select: { ref: true, paidAt: true } },
  account: { select: { ref: true } },
  shop: { select: { name: true } },
  customer: { select: { id: true, name: true, userId: true } },
  issuedBy: { select: { id: true, name: true } }
} satisfies Prisma.ReceiptInclude;

type ReceiptWithRelations = Prisma.ReceiptGetPayload<{ include: typeof receiptInclude }>;

function receiptShape(receipt: ReceiptWithRelations) {
  return {
    id: receipt.id,
    ref: receipt.ref,
    paymentId: receipt.paymentId,
    paymentRef: receipt.payment.ref,
    accountId: receipt.accountId,
    accountRef: receipt.account.ref,
    shopId: receipt.shopId,
    shopName: receipt.shop.name,
    customerId: receipt.customerId,
    customerName: receipt.customer.name,
    issuedTo: receipt.customer.name,
    amount: money(receipt.amount),
    method: receipt.method,
    balanceAfter: money(receipt.balanceAfter),
    issuedById: receipt.issuedById,
    issuedBy: receipt.issuedBy?.name ?? null,
    date: receipt.issuedAt,
    issuedAt: receipt.issuedAt
  };
}

async function scopedWhere(req: Request, query: ReceiptListQuery): Promise<Prisma.ReceiptWhereInput> {
  const role = req.auth!.user.role;
  if (role === "ADMIN") {
    return {
      ...(query.shopId ? { shopId: query.shopId } : {}),
      ...(query.accountId ? { accountId: query.accountId } : {})
    };
  }

  if (role === "CUSTOMER") {
    const customer = await prisma.customer.findUnique({
      where: { userId: req.auth!.user.id },
      select: { id: true }
    });
    if (!customer) throw new HttpError(404, "Customer profile not found.");
    if (query.shopId || query.accountId) {
      throw new HttpError(403, "You do not have access to those receipts.");
    }
    return { customerId: customer.id };
  }

  if (!req.shopId) throw new HttpError(403, "You are not linked to an active shop.");
  if (query.shopId && query.shopId !== req.shopId) {
    throw new HttpError(403, "You do not have access to that shop.");
  }
  return {
    shopId: req.shopId,
    ...(query.accountId ? { accountId: query.accountId } : {})
  };
}

export async function listReceipts(query: ReceiptListQuery, req: Request) {
  const scope = await scopedWhere(req, query);
  const where: Prisma.ReceiptWhereInput = {
    ...scope,
    ...(query.q
      ? {
          OR: [
            { ref: { contains: query.q, mode: "insensitive" } },
            { payment: { ref: { contains: query.q, mode: "insensitive" } } },
            { account: { ref: { contains: query.q, mode: "insensitive" } } },
            { customer: { name: { contains: query.q, mode: "insensitive" } } }
          ]
        }
      : {})
  };
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [items, total, amount, thisMonth, settled] = await Promise.all([
    prisma.receipt.findMany({
      where,
      orderBy: { issuedAt: "desc" },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      include: receiptInclude
    }),
    prisma.receipt.count({ where }),
    prisma.receipt.aggregate({ where, _sum: { amount: true } }),
    prisma.receipt.count({ where: { ...where, issuedAt: { gte: monthStart } } }),
    prisma.receipt.count({ where: { ...where, balanceAfter: { lte: 0 } } })
  ]);

  return {
    items: items.map(receiptShape),
    total,
    page: query.page,
    limit: query.limit,
    stats: {
      count: total,
      amount: money(amount._sum.amount),
      issuedThisMonth: thisMonth,
      settled
    }
  };
}

export async function getReceipt(id: string, req: Request) {
  const receipt = await prisma.receipt.findUnique({ where: { id }, include: receiptInclude });
  if (!receipt) throw new HttpError(404, "Receipt not found.");

  const role = req.auth!.user.role;
  if (role === "ADMIN") return { receipt: receiptShape(receipt) };
  if (role === "CUSTOMER") {
    if (receipt.customer.userId !== req.auth!.user.id) {
      throw new HttpError(403, "You do not have access to this receipt.");
    }
  } else if (receipt.shopId !== req.shopId) {
    throw new HttpError(403, "You do not have access to this receipt.");
  }

  return { receipt: receiptShape(receipt) };
}
