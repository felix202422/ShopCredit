import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import { env } from "./config/env";
import { healthRouter } from "./routes/health";
import { authRouter } from "./modules/auth/auth.routes";
import { shopsRouter } from "./modules/shops/shops.routes";
import { customersRouter } from "./modules/customers/customers.routes";
import { applicationsRouter } from "./modules/applications/applications.routes";
import { accountsRouter, paymentsRouter } from "./modules/accounts/accounts.routes";
import { adminRouter } from "./modules/admin/admin.routes";
import { notificationsRouter } from "./modules/notifications/notifications.routes";
import { receiptsRouter } from "./modules/receipts/receipts.routes";
import { reportsRouter } from "./modules/reports/reports.routes";
import { attachSession, requireSameOrigin } from "./middleware/auth";
import { requestLog } from "./middleware/requestLog";
import { staticFrontend } from "./middleware/staticFrontend";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";
import { contactRouter } from "./modules/contact/contact.routes";

export function createApp() {
  const app = express();

  // Behind a reverse proxy in production (needed for correct client IPs).
  app.set("trust proxy", 1);
  app.disable("x-powered-by");

  // Security headers. The site is served from this origin too, so the policy
  // must permit its CDN assets (bootstrap/chart.js/font-awesome + Google Fonts).
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          baseUri: ["'self'"],
          objectSrc: ["'none'"],
          formAction: ["'self'"],
          frameAncestors: ["'self'"],
          scriptSrc: ["'self'", "https://cdn.jsdelivr.net", "https://cdnjs.cloudflare.com"],
          scriptSrcAttr: ["'self'"],
          styleSrc: [
            "'self'",
            "https://fonts.googleapis.com",
            "https://cdn.jsdelivr.net",
            "https://cdnjs.cloudflare.com",
            "'unsafe-inline'"
          ],
          fontSrc: ["'self'", "https://fonts.gstatic.com", "https://cdnjs.cloudflare.com", "data:"],
          imgSrc: ["'self'", "data:"],
          connectSrc: ["'self'"]
        }
      }
    })
  );
  app.use(requestLog);
  // Cookies (session auth) must work cross-origin in development, where the
  // frontend runs on another port.
  app.use(
    cors({
      origin: env.origins,
      credentials: true,
      allowedHeaders: ["Content-Type", "X-CSRF-Token", "X-Shop-Id"],
      exposedHeaders: ["X-CSRF-Token"]
    })
  );

  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());

  // Generous global limit; /auth routes get their own tighter limits.
  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: env.NODE_ENV === "test" ? 100_000 : 500,
      standardHeaders: "draft-7",
      legacyHeaders: false
    })
  );

  // Reject cross-origin state-changing requests from untrusted origins.
  app.use("/api/v1", requireSameOrigin);

  // Resolve the session cookie into req.auth for every request.
  app.use("/api/v1", attachSession);

  app.use("/api/v1/health", healthRouter);
  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/contact", contactRouter); // public marketing-site form
  app.use("/api/v1/shops", shopsRouter);
  app.use("/api/v1/customers", customersRouter);
  app.use("/api/v1/applications", applicationsRouter);
  app.use("/api/v1/accounts", accountsRouter);
  app.use("/api/v1/payments", paymentsRouter);
  app.use("/api/v1/receipts", receiptsRouter);
  app.use("/api/v1/notifications", notificationsRouter);
  app.use("/api/v1/reports", reportsRouter);
  app.use("/api/v1/admin", adminRouter);

  // Single-origin hosting: serve the HTML frontend from this same app so the
  // SameSite=Lax session cookie works without a second domain (see
  // middleware/staticFrontend.ts for the allow-list).
  const web = staticFrontend();
  if (web) app.use(web);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
