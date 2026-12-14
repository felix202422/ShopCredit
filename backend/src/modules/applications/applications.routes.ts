import { NextFunction, Request, Response, Router } from "express";
import { z } from "zod";
import { HttpError } from "../../middleware/errorHandler";
import {
  requireAuth,
  requireCsrf,
  requirePermission,
  requireShopAccess
} from "../../middleware/auth";
import * as service from "./applications.service";
import * as accountsService from "../accounts/accounts.service";
import { issueSchema } from "../accounts/accounts.schemas";
import {
  applicationListQuerySchema,
  cancelSchema,
  decideSchema,
  rejectSchema,
  submitApplicationSchema
} from "./applications.schemas";

export const applicationsRouter = Router();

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
 * caller may act on this application (member / owning customer / admin).
 */
function requireApplicationScope(req: Request, res: Response, next: NextFunction): void {
  service
    .loadScoped(req.params.id, req)
    .then(() => next())
    .catch(next);
}

/** Approve/reject belong to the shop owner (or admin) - attendants are view-only. */
function requireDeciderRole(req: Request, res: Response, next: NextFunction): void {
  const role = req.auth?.user.role;
  if (role === "SHOP" || role === "ADMIN") return next();
  if (!req.auth) {
    res.status(401).json({ error: { message: "Sign in to continue." } });
    return;
  }
  res.status(403).json({ error: { message: "Only the shop owner can decide on applications." } });
}

/* -------------------------------------------------------------------- list */

applicationsRouter.get(
  "/",
  requireAuth,
  requireShopAccess, // sets req.shopId for shop staff; CUSTOMER/ADMIN pass with null
  h((req) => service.listApplications(validate(applicationListQuerySchema, req.query), req))
);

/* ------------------------------------------------------------------ submit */

applicationsRouter.post(
  "/",
  requireAuth,
  requireShopAccess,
  requireCsrf,
  h((req, res) => {
    res.status(201);
    return service.submitApplication(validate(submitApplicationSchema, req.body), req);
  })
);

/* ------------------------------------------------------------------ detail */

applicationsRouter.get(
  "/:id",
  requireAuth,
  requireApplicationScope,
  h((req) => service.getApplication(req.params.id, req))
);

/* --------------------------------------------------------------- decisions */

applicationsRouter.post(
  "/:id/approve",
  requireAuth,
  requireCsrf,
  requireDeciderRole,
  requireApplicationScope,
  h((req) => service.decide(req.params.id, validate(decideSchema, req.body), req, "approve"))
);

applicationsRouter.post(
  "/:id/reject",
  requireAuth,
  requireCsrf,
  requireDeciderRole,
  requireApplicationScope,
  h((req) => service.decide(req.params.id, validate(rejectSchema, req.body), req, "reject"))
);

/* ---------------------------------------------------------------- issuance */

/**
 * Approved -> credit account (Phase 5). Permission gate needs requireShopAccess
 * first so req.permissions is populated for attendants; scope still runs
 * before body validation.
 */
applicationsRouter.post(
  "/:id/issue",
  requireAuth,
  requireCsrf,
  requireShopAccess,
  requirePermission("canIssueCredit"),
  requireApplicationScope,
  h((req, res) => {
    res.status(201);
    return accountsService.issueApplication(req.params.id, validate(issueSchema, req.body), req);
  })
);

applicationsRouter.post(
  "/:id/cancel",
  requireAuth,
  requireCsrf,
  requireApplicationScope,
  h((req) => service.cancelApplication(req.params.id, validate(cancelSchema, req.body), req))
);
