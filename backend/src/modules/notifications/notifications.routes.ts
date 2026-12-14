import { NextFunction, Request, Response, Router } from "express";
import { z } from "zod";
import { HttpError } from "../../middleware/errorHandler";
import { requireAuth, requireCsrf, requireShopAccess } from "../../middleware/auth";
import * as service from "./notifications.service";
import { notificationListQuerySchema } from "./notifications.schemas";

export const notificationsRouter = Router();

function validate<S extends z.ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data);
  if (!result.success) throw new HttpError(400, result.error.issues[0]?.message ?? "Invalid request.");
  return result.data;
}

function h(handler: (req: Request, res: Response) => Promise<unknown>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(handler(req, res))
      .then((payload) => {
        if (payload !== undefined && !res.headersSent) res.json(payload);
      })
      .catch(next);
  };
}

notificationsRouter.use(requireAuth, requireShopAccess);
notificationsRouter.get("/", h((req) => service.listNotifications(validate(notificationListQuerySchema, req.query), req)));
notificationsRouter.patch("/:id/read", requireCsrf, h((req) => service.markNotificationRead(req.params.id, req)));
notificationsRouter.post("/read-all", requireCsrf, h((req) => service.markAllNotificationsRead(req)));
