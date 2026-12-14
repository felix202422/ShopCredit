import { NextFunction, Request, Response, Router } from "express";
import { z } from "zod";
import { HttpError } from "../../middleware/errorHandler";
import { requireAuth, requireCsrf, requirePermission, requireShopAccess } from "../../middleware/auth";
import * as service from "./customers.service";
import { createCustomerSchema, customerListQuerySchema, updateCustomerSchema } from "./customers.schemas";

export const customersRouter = Router();

function validate<S extends z.ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new HttpError(400, result.error.issues[0]?.message ?? "Invalid request.");
  }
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

customersRouter.get(
  "/",
  requireAuth,
  requireShopAccess,
  h((req) => service.listCustomers(validate(customerListQuerySchema, req.query), req))
);

customersRouter.post(
  "/",
  requireAuth,
  requireShopAccess,
  requireCsrf,
  requirePermission("canRegisterCustomer"),
  h((req, res) => {
    res.status(201);
    return service.createCustomer(validate(createCustomerSchema, req.body), req);
  })
);

customersRouter.get(
  "/:id",
  requireAuth,
  requireShopAccess,
  h((req) => service.getCustomer(req.params.id, req))
);

customersRouter.patch(
  "/:id",
  requireAuth,
  requireShopAccess,
  requireCsrf,
  requirePermission("canRegisterCustomer"),
  h((req) => service.updateCustomer(req.params.id, validate(updateCustomerSchema, req.body), req))
);
