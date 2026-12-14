import { NextFunction, Request, Response } from "express";
import { prisma } from "../config/prisma";
import { env } from "../config/env";
import { safeEqual, sha256 } from "../lib/tokens";

export const SESSION_COOKIE = "shopcredit.sid";

export interface AuthContext {
  user: {
    id: string;
    email: string;
    name: string;
    phone: string | null;
    role: "ADMIN" | "SHOP" | "ATTENDANT" | "CUSTOMER";
    status: "ACTIVE" | "INACTIVE" | "SUSPENDED";
  };
  session: { id: string; csrfToken: string; expiresAt: Date };
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
      /** Set by requireShopAccess: the shop this request is scoped to (null for admins/customers). */
      shopId?: string | null;
      /** Attendant permissions from the shop membership. */
      permissions?: Record<string, boolean> | null;
    }
  }
}

/**
 * Resolves the session cookie into req.auth. Expired or invalid sessions are
 * cleared and the request continues as anonymous (requireAuth then rejects).
 */
export async function attachSession(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const raw = req.cookies?.[SESSION_COOKIE];
    if (!raw || typeof raw !== "string") return next();

    const session = await prisma.session.findUnique({
      where: { tokenHash: sha256(raw) },
      include: { user: true }
    });

    if (!session || session.expiresAt < new Date()) {
      if (session) await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
      res.clearCookie(SESSION_COOKIE, { path: "/" });
      return next();
    }

    if (session.user.status !== "ACTIVE") {
      // Suspended/inactive users keep no usable session.
      await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
      res.clearCookie(SESSION_COOKIE, { path: "/" });
      return next();
    }

    req.auth = {
      user: {
        id: session.user.id,
        email: session.user.email,
        name: session.user.name,
        phone: session.user.phone,
        role: session.user.role,
        status: session.user.status
      },
      session: {
        id: session.id,
        csrfToken: session.csrfToken,
        expiresAt: session.expiresAt
      }
    };
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.auth) {
    res.status(401).json({ error: { message: "Sign in to continue." } });
    return;
  }
  next();
}

export function requireRole(...roles: Array<AuthContext["user"]["role"]>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({ error: { message: "Sign in to continue." } });
      return;
    }
    if (!roles.includes(req.auth.user.role)) {
      res.status(403).json({ error: { message: "You do not have permission to do that." } });
      return;
    }
    next();
  };
}

/**
 * Shop-level tenant scope. Attaches req.shopId:
 *  - ADMIN  -> null (platform scope; every resource route must treat this explicitly)
 *  - SHOP / ATTENDANT -> their membership shop; rejects if the request names
 *    a different shop (x-shop-id header) so ID tampering fails closed
 *  - CUSTOMER -> null (customer routes filter by their own customer record)
 */
export async function requireShopAccess(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.auth) {
      res.status(401).json({ error: { message: "Sign in to continue." } });
      return;
    }
    const { role, id } = req.auth.user;

    if (role === "ADMIN" || role === "CUSTOMER") {
      req.shopId = null;
      req.permissions = null;
      return next();
    }

    const memberships = await prisma.shopMembership.findMany({
      where: { userId: id, status: "ACTIVE" },
      orderBy: { createdAt: "asc" }
    });

    if (memberships.length === 0) {
      res.status(403).json({ error: { message: "You are not linked to an active shop." } });
      return;
    }

    const requested = req.get("x-shop-id");
    let membership = memberships[0];
    if (requested) {
      membership = memberships.find((m) => m.shopId === requested) ?? membership;
      if (membership.shopId !== requested) {
        res.status(403).json({ error: { message: "You do not have access to that shop." } });
        return;
      }
    }

    req.shopId = membership.shopId;
    req.permissions = (membership.permissions as Record<string, boolean> | null) ?? null;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Attendant permission gate (e.g. "canRegisterCustomer"). Mount AFTER
 * requireShopAccess so req.permissions is populated.
 *  - ADMIN / SHOP owners: always allowed
 *  - ATTENDANT: blocked only when the membership explicitly sets false;
 *    an absent permissions object means the shop granted the default set
 *  - CUSTOMER: never allowed
 */
export function requirePermission(key: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({ error: { message: "Sign in to continue." } });
      return;
    }
    const role = req.auth.user.role;
    if (role === "ADMIN" || role === "SHOP") return next();
    if (role === "ATTENDANT") {
      if (req.permissions && req.permissions[key] === false) {
        res.status(403).json({
          error: { message: "You do not have permission to do that. Ask the shop owner to update your access." }
        });
        return;
      }
      return next();
    }
    res.status(403).json({ error: { message: "You do not have permission to do that." } });
  };
}

/**
 * Synchronizer-token CSRF: every state-changing request on an authenticated
 * route must echo the session's csrfToken in X-CSRF-Token. Browsers cannot
 * read it cross-origin, so forged requests fail.
 */
export function requireCsrf(req: Request, res: Response, next: NextFunction): void {
  if (!req.auth) {
    res.status(401).json({ error: { message: "Sign in to continue." } });
    return;
  }
  const header = req.get("x-csrf-token");
  if (!header || !safeEqual(header, req.auth.session.csrfToken)) {
    res.status(403).json({ error: { message: "Invalid or missing CSRF token." } });
    return;
  }
  next();
}

/**
 * Rejects state-changing requests whose Origin header (when present) is not
 * an allowed frontend origin. Requests without an Origin (curl, server-to-
 * server) pass - they are not browser CSRF vectors.
 */
export function requireSameOrigin(req: Request, res: Response, next: NextFunction): void {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return next();

  const origin = req.get("origin");
  if (!origin) return next();

  const allowed = env.origins.includes(origin);
  const host = req.get("host");
  const selfOrigin = host ? `${req.protocol}://${host}` : null;
  if (allowed || (selfOrigin && origin === selfOrigin)) return next();

  res.status(403).json({ error: { message: "Request blocked: untrusted origin." } });
}
