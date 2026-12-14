import { z } from "zod";
import type { Prisma } from "@prisma/client";

/** Trim + lowercase emails. */
export const emailSchema = z
  .string()
  .trim()
  .min(1, "Enter your email address.")
  .email("Enter a valid email address.")
  .transform((v) => v.toLowerCase());

/** Accepts "+255 765 011 224", "+255765011224" etc. Stores the compact form. */
export const tzPhoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .refine((v) => /^\+255\d{9}$/.test(v), "Enter a valid Tanzanian phone number, e.g. +255 765 011 224.");

/** At least 8 characters and one letter (matches the frontend's stated rule). */
export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(72, "Password is too long.")
  .refine((v) => /[a-zA-Z]/.test(v), "Password must contain a letter.");

/**
 * Money: JSON number or decimal string, normalized to a 2-dp string before it
 * reaches Prisma so no float ever lands in a DECIMAL column.
 */
export const moneySchema = z
  .union([z.string(), z.number()])
  .refine(
    (v) =>
      typeof v === "number"
        ? Number.isFinite(v) && v >= 0 && v <= 1e12
        : /^\d{1,12}(\.\d{1,2})?$/.test(v),
    "Enter a valid amount."
  )
  .transform((v) => (typeof v === "number" ? v.toFixed(2) : v));

/** Digits-only phone form, used for duplicate detection. */
export function normalizePhone(value: string): string {
  return String(value || "").replace(/\D/g, "");
}

/**
 * API money serialization: always a 2-dp string ("1750.00").
 * Prisma's Decimal JSON uses toString(), which strips trailing zeros -
 * every money field in responses goes through this for a stable contract.
 */
export function money(value: Prisma.Decimal | number | null | undefined): string {
  if (value === null || value === undefined) return "0.00";
  if (typeof value === "number") return value.toFixed(2);
  return value.toFixed(2);
}
