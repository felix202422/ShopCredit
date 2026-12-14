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
  SESSION_SECRET: z.string().min(32).optional(),
  SESSION_TTL_HOURS: z.coerce.number().int().positive().default(168), // 7 days
  RESET_TOKEN_TTL_MINUTES: z.coerce.number().int().positive().default(15)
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
  isProd: parsed.data.NODE_ENV === "production"
};
