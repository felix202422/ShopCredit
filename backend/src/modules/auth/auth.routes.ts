import { NextFunction, Request, Response, Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { env } from "../../config/env";
import { HttpError } from "../../middleware/errorHandler";
import { requireAuth, requireCsrf } from "../../middleware/auth";
import * as service from "./auth.service";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerCustomerSchema,
  registerShopSchema,
  resetPasswordSchema,
  updateProfileSchema
} from "./auth.schemas";

export const authRouter = Router();

const isTest = env.NODE_ENV === "test";

/** Slower limit for everything under /auth. */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isTest ? 10_000 : 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: { message: "Too many attempts. Try again in a few minutes." } }
});

/** Tighter limit specifically for credential guessing. */
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isTest ? 10_000 : 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: { message: "Too many sign-in attempts. Try again in a few minutes." } }
});

function validate<S extends z.ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new HttpError(400, result.error.issues[0]?.message ?? "Invalid request.");
  }
  return result.data;
}

/** Async route wrapper: service errors flow to the central error handler. */
function h(
  handler: (req: Request, res: Response) => Promise<unknown>
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(handler(req, res))
      .then((payload) => {
        if (payload !== undefined && !res.headersSent) res.json(payload);
      })
      .catch(next);
  };
}

/* ------------------------------------------------------------------ auth */

authRouter.post(
  "/login",
  loginLimiter,
  h((req, res) => service.login(validate(loginSchema, req.body), req, res))
);

authRouter.post(
  "/logout",
  requireAuth,
  requireCsrf,
  h((req, res) => service.logout(req, res))
);

authRouter.get(
  "/me",
  requireAuth,
  h(async (req) => ({
    ...(await service.me(req.auth!.user.id)),
    csrfToken: req.auth!.session.csrfToken
  }))
);

authRouter.patch(
  "/me",
  requireAuth,
  requireCsrf,
  h((req) => service.updateProfile(req.auth!.user.id, validate(updateProfileSchema, req.body)))
);

/* ------------------------------------------------------------ register */

authRouter.post(
  "/register/shop",
  authLimiter,
  h((req, res) => {
    res.status(201);
    return service.registerShop(validate(registerShopSchema, req.body));
  })
);

authRouter.post(
  "/register/customer",
  authLimiter,
  h((req, res) => {
    res.status(201);
    return service.registerCustomer(validate(registerCustomerSchema, req.body));
  })
);

/* ----------------------------------------------------------- passwords */

authRouter.post(
  "/change-password",
  requireAuth,
  requireCsrf,
  h((req) =>
    service.changePassword(
      req.auth!.user.id,
      req.auth!.session.id,
      validate(changePasswordSchema, req.body)
    )
  )
);

authRouter.post(
  "/forgot-password",
  authLimiter,
  h((req) => service.forgotPassword(validate(forgotPasswordSchema, req.body).email))
);

authRouter.post(
  "/reset-password",
  authLimiter,
  h((req) => service.resetPassword(validate(resetPasswordSchema, req.body)))
);
