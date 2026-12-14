import { Router } from "express";
import { requireAuth, requireRole } from "../../middleware/auth";
import { adminShopsRouter } from "../shops/shops.routes";

/** Everything under /api/v1/admin is ADMIN-only; CSRF is enforced per route. */
export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole("ADMIN"));

adminRouter.use("/shops", adminShopsRouter);
