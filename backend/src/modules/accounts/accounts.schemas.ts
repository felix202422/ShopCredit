import { z } from "zod";
import { moneySchema } from "../../lib/validation";

/** Frontend sends lowercase enum values - normalize to the Prisma form. */
const accountStatus = z.preprocess(
  (v) => (typeof v === "string" ? v.toUpperCase() : v),
  z.enum(["ACTIVE", "PARTIALLY_PAID", "PAID", "OVERDUE", "CANCELLED"])
);

const accountType = z.preprocess(
  (v) => (typeof v === "string" ? v.toUpperCase() : v),
  z.enum(["GOODS", "CASH"])
);

const paymentMethod = z.preprocess(
  (v) => (typeof v === "string" ? v.toUpperCase() : v),
  z.enum(["CASH", "MOBILE", "BANK", "CARD"])
);

export const accountListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: accountStatus.optional(),
  type: accountType.optional(),
  shopId: z.string().trim().min(1).optional(), // admin platform filter
  customerId: z.string().trim().min(1).optional(),
  sort: z.enum(["newest", "oldest", "balance"]).default("newest"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export const issueSchema = z.object({
  note: z.string().trim().max(140).optional()
});

export const recordPaymentSchema = z.object({
  amount: moneySchema, // > 0 enforced in the service against the balance
  method: paymentMethod.default("CASH"),
  note: z.string().trim().max(120).optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a YYYY-MM-DD payment date.")
    .optional(),
  idempotencyKey: z.string().trim().min(8).max(64).optional()
});

export const paymentListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  method: paymentMethod.optional(),
  accountId: z.string().trim().min(1).optional(),
  customerId: z.string().trim().min(1).optional(),
  shopId: z.string().trim().min(1).optional(), // admin platform filter
  sort: z.enum(["newest", "oldest", "amount"]).default("newest"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export type AccountListQuery = z.infer<typeof accountListQuerySchema>;
export type IssueInput = z.infer<typeof issueSchema>;
export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;
export type PaymentListQuery = z.infer<typeof paymentListQuerySchema>;
