/* Runs before the test file's imports evaluate: point the app at the test
   database and disable rate limiting before src/config/env.ts loads. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

process.env.NODE_ENV = "test";

/* Test database URL resolution order:
   1. TEST_DATABASE_URL (CI / explicit override)
   2. DATABASE_URL from backend/.env with the database name swapped to
      shopcredit_test (local development - no secrets checked in)
   3. a placeholder that requires no real credentials until configured */
function resolveTestDatabaseUrl(): string {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;

  try {
    const envFile = readFileSync(resolve(__dirname, "../.env"), "utf8");
    const match = envFile.match(/^DATABASE_URL\s*=\s*"?([^"\r\n]+)"?/m);
    if (match) {
      return match[1].replace(/\/[^/?]+(\?|$)/, "/shopcredit_test$1");
    }
  } catch {
    /* no .env - fall through to the placeholder */
  }

  return "postgresql://postgres:YOUR_PASSWORD@127.0.0.1:5432/shopcredit_test?schema=public";
}

process.env.DATABASE_URL = resolveTestDatabaseUrl();
process.env.FRONTEND_ORIGIN = "http://127.0.0.1:4193";
process.env.SESSION_TTL_HOURS = "168";
process.env.RESET_TOKEN_TTL_MINUTES = "15";
// The forgot-password suite completes the flow without an email provider:
// it needs the dev echo of the reset token (never available in production).
process.env.DEV_RESET_TOKENS = "true";
