import { NextFunction, Request, Response, Router } from "express";
import { z } from "zod";
import { HttpError } from "../../middleware/errorHandler";
import { requireAuth, requireShopAccess } from "../../middleware/auth";
import * as service from "./receipts.service";
import { receiptListQuerySchema } from "./receipts.schemas";

export const receiptsRouter = Router();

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

receiptsRouter.use(requireAuth, requireShopAccess);
receiptsRouter.get("/", h((req) => service.listReceipts(validate(receiptListQuerySchema, req.query), req)));
receiptsRouter.get("/:id", h((req) => service.getReceipt(req.params.id, req)));
