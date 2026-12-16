import { NextFunction, Request, Response, Router } from "express";
import { z } from "zod";
import { HttpError } from "../../middleware/errorHandler";
import {
  requireAuth,
  requireCsrf,
  requirePermission,
  requireShopAccess
} from "../../middleware/auth";
import * as service from "./accounts.service";
import {
  accountListQuerySchema,
  paymentListQuerySchema,
  recordPaymentSchema
} from "./accounts.schemas";

export const accountsRouter = Router();
export const paymentsRouter = Router();

function validate<S extends z.ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new HttpError(400, result.error.issues[0]?.message ?? "Invalid request.");
  }
  return result.data;
}

/** Async route wrapper: service errors flow to the central error handler. */
function h(handler: (req: Request, res: Response) => Promise<unknown>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(handler(req, res))
      .then((payload) => {
        if (payload !== undefined && !res.headersSent) res.json(payload);
      })
      .catch(next);
  };
}

/**
 * Tenant scope for /:id routes, run BEFORE body validation: proves the
 * caller may act on this account (member / owning customer / admin).
 */
function requireAccountScope(req: Request, res: Response, next: NextFunction): void {
  service
    .loadScopedAccount(req.params.id, req)
    .then(() => next())
    .catch(next);
}

/* -------------------------------------------------------------------- list */

accountsRouter.get(
  "/",
  requireAuth,
  requireShopAccess, // sets req.shopId (+ permissions) for shop staff
  h((req) => service.listAccounts(validate(accountListQuerySchema, req.query), req))
);

/* ------------------------------------------------------------------ detail */

accountsRouter.get(
  "/:id",
  requireAuth,
  requireAccountScope,
  h((req) => service.getAccount(req.params.id, req))
);

/* -------------------------------------------------------------- repayment */

accountsRouter.post(
  "/:id/payments",
  requireAuth,
  requireCsrf,
  requireShopAccess, // loads req.permissions for the attendant gate below
  requirePermission("canRecordRepayment"),
  requireAccountScope, // scope before body validation
  h(async (req, res) => {
    const payload = await service.recordPayment(req.params.id, validate(recordPaymentSchema, req.body), req);
    // A replayed idempotency key is not a new resource.
    res.status(payload.duplicate ? 200 : 201);
    return payload;
  })
);

/* ------------------------------------------------------- reminders */

accountsRouter.post(
  "/:id/reminders",
  requireAuth,
  requireCsrf,
  requireShopAccess, // shop-desk action: members only, never the customer portal
  requirePermission("canRecordRepayment"), // CUSTOMER is refused here
  requireAccountScope,
  h((req) => service.sendReminder(req.params.id, req))
);

/* ------------------------------------------------------- payments (shop-wide) */

paymentsRouter.get(
  "/",
  requireAuth,
  requireShopAccess,
  h((req) => service.listPayments(validate(paymentListQuerySchema, req.query), req))
);
