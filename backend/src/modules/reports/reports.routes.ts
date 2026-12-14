import { NextFunction, Request, Response, Router } from "express";
import { z } from "zod";
import { HttpError } from "../../middleware/errorHandler";
import { requireAuth, requireRole, requireShopAccess } from "../../middleware/auth";
import * as service from "./reports.service";
import { reportQuerySchema } from "./reports.schemas";

export const reportsRouter = Router();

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

reportsRouter.use(requireAuth, requireShopAccess);
reportsRouter.get("/dashboard", h((req) => service.dashboard(req, validate(reportQuerySchema, req.query))));
reportsRouter.get("/monthly", h((req) => service.monthlyReport(req, validate(reportQuerySchema, req.query))));
reportsRouter.get("/aging", h((req) => service.agingReport(req)));
reportsRouter.get("/shops", requireRole("ADMIN"), h((req) => service.shopPerformance(req)));
