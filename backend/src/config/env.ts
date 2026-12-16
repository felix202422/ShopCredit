import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z
    .string()
    .refine(
      (v) => v.startsWith("postgresql://") || v.startsWith("postgres://"),
      "DATABASE_URL must be a PostgreSQL connection string"
    ),
  FRONTEND_ORIGIN: z.string().default("http://127.0.0.1:4193"),
  SESSION_TTL_HOURS: z.coerce.number().int().positive().default(168), // 7 days
  RESET_TOKEN_TTL_MINUTES: z.coerce.number().int().positive().default(15),
  // When "true", POST /auth/forgot-password returns the reset token in the
  // response so the flow can be completed without an email provider. Local
  // development and the test suite only - forced off in production below.
  DEV_RESET_TOKENS: z.enum(["true", "false"]).default("false")
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment configuration:");
  for (const issue of parsed.error.issues) {
    console.error(`  ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = {
  ...parsed.data,
  origins: parsed.data.FRONTEND_ORIGIN.split(",")
    .map((s) => s.trim())
    .filter(Boolean),
  isProd: parsed.data.NODE_ENV === "production",
  // The dev token escape hatch can never be on in production, whatever the
  // environment says - a shipped reset token would take over any account.
  devResetTokens: parsed.data.DEV_RESET_TOKENS === "true" && parsed.data.NODE_ENV !== "production"
};
