import { z } from "zod";
import { emailSchema, passwordSchema, tzPhoneSchema } from "../../lib/validation";

const email = emailSchema;
const tzPhone = tzPhoneSchema;
const password = passwordSchema;

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password.")
});

export const registerShopSchema = z.object({
  ownerName: z.string().trim().min(2, "Enter the owner's full name."),
  shopName: z.string().trim().min(2, "Enter your shop name."),
  category: z.string().trim().min(1, "Choose a category."),
  city: z.string().trim().min(1, "Enter your city."),
  email,
  phone: tzPhone,
  address: z.string().trim().min(3, "Enter your shop's street address."),
  password
});

export const registerCustomerSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name."),
  phone: tzPhone,
  email,
  address: z.string().trim().min(3, "Enter your home address."),
  occupation: z.string().trim().min(1, "Tell us how you earn a living."),
  nationalId: z.string().trim().optional(),
  password
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password."),
  newPassword: password
});

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z.object({
  token: z.string().min(10, "Invalid reset token."),
  newPassword: password
});

/** PATCH /auth/me - only the fields the account screen edits. */
export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2, "Enter your full name.").optional(),
    // optional() must wrap the transform so a MISSING key stays missing
    // (otherwise the transform would materialise "" and an empty patch body
    // would pass the "something to update" check below).
    phone: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v === undefined ? undefined : v.replace(/[\s-]/g, "")))
      .refine(
        (v) => v === undefined || v === "" || /^\+255\d{9}$/.test(v),
        "Enter a valid Tanzanian phone number, e.g. +255 765 011 224."
      ),
    email: email.optional(),
    notificationsEnabled: z.boolean().optional()
  })
  .refine(
    (v) =>
      v.name !== undefined ||
      v.phone !== undefined ||
      v.email !== undefined ||
      v.notificationsEnabled !== undefined,
    "Nothing to update."
  );

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterShopInput = z.infer<typeof registerShopSchema>;
export type RegisterCustomerInput = z.infer<typeof registerCustomerSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
