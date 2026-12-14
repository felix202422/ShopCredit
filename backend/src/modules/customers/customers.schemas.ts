import { z } from "zod";
import { moneySchema, tzPhoneSchema } from "../../lib/validation";

export const customerListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
  shopId: z.string().trim().min(1).optional(), // admin filter
  sort: z.enum(["newest", "oldest", "name", "limit"]).default("newest"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export const createCustomerSchema = z.object({
  name: z.string().trim().min(2, "Enter the customer's full name.").max(120),
  phone: tzPhoneSchema,
  email: z.string().trim().email("Enter a valid email address.").max(160).optional().or(z.literal("")),
  nationalId: z.string().trim().max(40).optional(),
  address: z.string().trim().max(200).optional(),
  occupation: z.string().trim().max(120).optional(),
  creditLimit: moneySchema.optional(),
  notes: z.string().trim().max(1000).optional(),
  shopId: z.string().trim().min(1).optional() // admins must name the shop
});

export const updateCustomerSchema = createCustomerSchema
  .omit({ shopId: true })
  .extend({ status: z.enum(["ACTIVE", "INACTIVE"]).optional() })
  .partial();

export type CustomerListQuery = z.infer<typeof customerListQuerySchema>;
export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;
export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;
