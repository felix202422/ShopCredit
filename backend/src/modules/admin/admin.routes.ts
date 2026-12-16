import { NextFunction, Request, Response, Router } from "express";
import { z } from "zod";
import { HttpError } from "../../middleware/errorHandler";
import { requireAuth, requireCsrf, requireRole } from "../../middleware/auth";
import { adminShopsRouter } from "../shops/shops.routes";
import { adminContactRouter } from "../contact/contact.routes";
import * as service from "./admin.service";

/** Everything under /api/v1/admin is ADMIN-only; CSRF is enforced per route. */
export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole("ADMIN"));

adminRouter.use("/shops", adminShopsRouter);
adminRouter.use("/contact", adminContactRouter);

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

const userStatusSchema = z.object({
  status: z
    .enum(["ACTIVE", "INACTIVE", "active", "inactive"])
    .transform((v): "ACTIVE" | "INACTIVE" => v.toUpperCase() as "ACTIVE" | "INACTIVE")
});

/* ------------------------------------------------------ platform settings */

adminRouter.get("/settings", h(() => service.getPlatformSettings()));

adminRouter.patch(
  "/settings",
  requireCsrf,
  h((req) =>
    service.updatePlatformSettings(
      validate(service.platformSettingsSchema, req.body),
      req
    )
  )
);

/* ----------------------------------------------------------------- users */

adminRouter.get("/users", h(() => service.listUsers()));

adminRouter.patch(
  "/users/:id/status",
  requireCsrf,
  h((req) =>
    service.setUserStatus(req.params.id, validate(userStatusSchema, req.body).status, req)
  )
);

/* ----------------------------------------------------------- audit trail */

adminRouter.get("/audit", h(() => service.listAuditLogs()));
