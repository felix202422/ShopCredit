import { z } from "zod";
import { moneySchema } from "../../lib/validation";

/** The frontend sends lowercase "goods"/"cash" - normalize to the enum form. */
const appType = z.preprocess(
  (v) => (typeof v === "string" ? v.toUpperCase() : v),
  z.enum(["GOODS", "CASH"])
);

const appStatus = z.preprocess(
  (v) => (typeof v === "string" ? v.toUpperCase() : v),
  z.enum(["PENDING", "APPROVED", "REJECTED", "DISBURSED", "CANCELLED"])
);

export const applicationListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: appStatus.optional(),
  type: appType.optional(),
  shopId: z.string().trim().min(1).optional(), // admin platform filter
  customerId: z.string().trim().min(1).optional(),
  sort: z.enum(["newest", "oldest", "amount"]).default("newest"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

const applicationItemSchema = z.object({
  name: z.string().trim().min(1, "Enter an item name.").max(120),
  qty: z.coerce.number().int().min(1, "Quantity must be at least 1.").max(9999),
  unitPrice: moneySchema
});

export const submitApplicationSchema = z.object({
  shopId: z.string().trim().min(1).optional(), // required for customer-portal submissions
  customerId: z.string().trim().min(1, "Select the customer."),
  type: appType,
  amount: moneySchema.optional(), // cash only; goods amounts derive from items
  items: z.array(applicationItemSchema).min(1, "Add at least one item.").max(50).optional(),
  termMonths: z.coerce.number().int().min(1).max(60),
  purpose: z.string().trim().max(300).optional()
});

export const decideSchema = z.object({
  note: z.string().trim().max(500).optional()
});

export const rejectSchema = z.object({
  reason: z
    .string({ required_error: "A rejection reason is required." })
    .trim()
    .min(3, "A rejection reason is required.")
    .max(500)
});

export const cancelSchema = z.object({
  reason: z.string().trim().max(500).optional()
});

export type ApplicationListQuery = z.infer<typeof applicationListQuerySchema>;
export type SubmitApplicationInput = z.infer<typeof submitApplicationSchema>;
export type DecideInput = z.infer<typeof decideSchema>;
export type RejectInput = z.infer<typeof rejectSchema>;
export type CancelInput = z.infer<typeof cancelSchema>;
