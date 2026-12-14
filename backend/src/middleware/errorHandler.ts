import { NextFunction, Request, Response } from "express";

/** Minimal error with an HTTP status - thrown by handlers in later phases. */
export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({ error: { message: "Resource not found" } });
}

// Central error handler: never leak stack traces or database internals.
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: { message: err.message } });
    return;
  }

  // Body parser: malformed JSON
  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json({ error: { message: "Malformed JSON body" } });
    return;
  }

  console.error("[api] unhandled error:", err);
  res.status(500).json({ error: { message: "Internal server error" } });
}
