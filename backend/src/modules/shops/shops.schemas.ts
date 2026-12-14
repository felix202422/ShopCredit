import { z } from "zod";
import { moneySchema } from "../../lib/validation";

/** Public directory query: search, filters, pagination, sort. */
export const shopListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().max(100).optional(),
  city: z.string().trim().max(120).optional(),
  status: z.enum(["PENDING", "ACTIVE", "SUSPENDED"]).optional(), // admin use only
  sort: z.enum(["newest", "oldest", "rating", "name"]).default("newest"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

const shopTerms = {
  defaultRate: z.coerce.number().min(0).max(100),
  maxLimit: moneySchema,
  minTerm: z.coerce.number().int().min(1).max(60),
  maxTerm: z.coerce.number().int().min(1).max(60)
};

export const updateShopSchema = z
  .object({
    name: z.string().trim().min(2, "Enter your shop name.").max(120),
    category: z.string().trim().min(1, "Choose a category.").max(80),
    phone: z.string().trim().min(7, "Enter a contact phone number.").max(30),
    email: z.string().trim().email("Enter a valid email address.").max(160),
    address: z.string().trim().min(3, "Enter your shop's street address.").max(200),
    city: z.string().trim().min(2, "Enter your city.").max(120),
    description: z.string().trim().max(1000).optional()
  })
  .partial();

export const updateSettingsSchema = z
  .object({
    ...shopTerms,
    graceDays: z.coerce.number().int().min(0).max(30),
    autoReminders: z.boolean(),
    smsAlerts: z.boolean(),
    emailReceipts: z.boolean()
  })
  .partial()
  .refine((v) => v.maxTerm === undefined || v.minTerm === undefined || v.maxTerm >= v.minTerm, {
    message: "Maximum term must be at least the minimum term.",
    path: ["maxTerm"]
  });

const permissionsSchema = z.object({
  canIssueCredit: z.boolean(),
  canRecordRepayment: z.boolean(),
  canRegisterCustomer: z.boolean()
});

export const addStaffSchema = z.object({
  name: z.string().trim().min(2, "Enter the attendant's full name."),
  email: z.string().trim().email("Enter a valid email address.").transform((v) => v.toLowerCase()),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ""))
    .refine((v) => v === "" || /^\+255\d{9}$/.test(v), "Enter a valid Tanzanian phone number.")
    .optional(),
  password: z.string().min(8, "Use at least 8 characters.").max(72).optional(),
  permissions: permissionsSchema.partial().optional()
});

export const updateStaffSchema = z
  .object({
    status: z.enum(["ACTIVE", "INACTIVE"]),
    permissions: permissionsSchema.partial()
  })
  .partial()
  .refine((v) => v.status !== undefined || v.permissions !== undefined, {
    message: "Nothing to update."
  });

export const setShopStatusSchema = z.object({
  status: z.enum(["ACTIVE", "SUSPENDED"]),
  reason: z.string().trim().max(500).optional()
});

export type ShopListQuery = z.infer<typeof shopListQuerySchema>;
export type UpdateShopInput = z.infer<typeof updateShopSchema>;
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
export type AddStaffInput = z.infer<typeof addStaffSchema>;
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;
export type SetShopStatusInput = z.infer<typeof setShopStatusSchema>;
