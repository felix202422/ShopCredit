import { NextFunction, Request, Response } from "express";

/**
 * One log line per finished request: method, path, status, duration.
 * Quiet in tests; gives production (Render logs) basic visibility.
 */
export function requestLog(req: Request, res: Response, next: NextFunction): void {
  if (process.env.NODE_ENV === "test") {
    next();
    return;
  }
  const started = process.hrtime.bigint();
  res.on("finish", () => {
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    // Query strings can carry tokens in rare cases - log the path only.
    console.log(`${req.method} ${req.path} ${res.statusCode} ${ms.toFixed(1)}ms`);
  });
  next();
}
