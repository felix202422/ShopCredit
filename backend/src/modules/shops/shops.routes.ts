import { NextFunction, Request, Response, Router } from "express";
import { z } from "zod";
import { HttpError } from "../../middleware/errorHandler";
import { requireAuth, requireCsrf } from "../../middleware/auth";
import * as service from "./shops.service";
import {
  addStaffSchema,
  setShopStatusSchema,
  shopListQuerySchema,
  updateSettingsSchema,
  updateShopSchema,
  updateStaffSchema
} from "./shops.schemas";

export const shopsRouter = Router();
export const adminShopsRouter = Router();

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

/** Owner-only scope check, run BEFORE body validation (auth before parsing). */
function requireOwnerParam(req: Request, res: Response, next: NextFunction): void {
  service.assertOwner(req, req.params.id).then(() => next()).catch(next);
}

/** Member scope check (owner, attendant or admin), before body validation. */
function requireMemberParam(req: Request, res: Response, next: NextFunction): void {
  service.assertMember(req, req.params.id).then(() => next()).catch(next);
}

/* ------------------------------------------------------------- public read */

shopsRouter.get(
  "/",
  h((req) => service.listShops(validate(shopListQuerySchema, req.query), req.auth?.user.role === "ADMIN"))
);

shopsRouter.get(
  "/:id",
  h((req) => service.getShop(req.params.id, req))
);

/* ------------------------------------------------------------ shop manager */

shopsRouter.patch(
  "/:id",
  requireAuth,
  requireCsrf,
  requireOwnerParam,
  h((req) => service.updateProfile(req.params.id, validate(updateShopSchema, req.body), req))
);

shopsRouter.get(
  "/:id/dashboard",
  requireAuth,
  requireMemberParam,
  h((req) => service.dashboard(req.params.id, req))
);

shopsRouter.get(
  "/:id/settings",
  requireAuth,
  requireOwnerParam,
  h((req) => service.getSettings(req.params.id, req))
);

shopsRouter.patch(
  "/:id/settings",
  requireAuth,
  requireCsrf,
  requireOwnerParam,
  h((req) => service.updateSettings(req.params.id, validate(updateSettingsSchema, req.body), req))
);

/* ------------------------------------------------------------------ staff */

shopsRouter.get(
  "/:id/staff",
  requireAuth,
  requireOwnerParam,
  h((req) => service.listStaff(req.params.id, req))
);

shopsRouter.post(
  "/:id/staff",
  requireAuth,
  requireCsrf,
  requireOwnerParam,
  h((req, res) => {
    res.status(201);
    return service.addStaff(req.params.id, validate(addStaffSchema, req.body), req);
  })
);

shopsRouter.patch(
  "/:id/staff/:userId",
  requireAuth,
  requireCsrf,
  requireOwnerParam,
  h((req) => service.updateStaff(req.params.id, req.params.userId, validate(updateStaffSchema, req.body), req))
);

shopsRouter.delete(
  "/:id/staff/:userId",
  requireAuth,
  requireCsrf,
  requireOwnerParam,
  h((req) => service.removeStaff(req.params.id, req.params.userId, req))
);

/* ------------------------------------------------------------------ admin */

adminShopsRouter.get(
  "/",
  h((req) => service.adminList(validate(shopListQuerySchema, req.query)))
);

adminShopsRouter.get(
  "/:id",
  h((req) => service.adminDetail(req.params.id))
);

adminShopsRouter.post(
  "/:id/status",
  requireCsrf,
  h((req) => service.setStatus(req.params.id, validate(setShopStatusSchema, req.body), req))
);
