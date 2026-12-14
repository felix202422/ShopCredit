import { Router } from "express";
import { prisma } from "../config/prisma";

export const healthRouter = Router();

/**
 * GET /api/v1/health
 * Liveness + database reachability check.
 */
healthRouter.get("/", async (_req, res) => {
  let db: "up" | "down" = "up";
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    db = "down";
  }

  res.status(db === "up" ? 200 : 503).json({
    status: db === "up" ? "ok" : "degraded",
    service: "shopcredit-api",
    db,
    time: new Date().toISOString()
  });
});
