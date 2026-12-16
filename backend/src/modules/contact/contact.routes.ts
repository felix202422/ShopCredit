import { NextFunction, Request, Response, Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { env } from "../../config/env";
import { prisma } from "../../config/prisma";
import { HttpError } from "../../middleware/errorHandler";
import { emailSchema } from "../../lib/validation";

/** Public contact form (marketing site) + admin inbox listing. */
export const contactRouter = Router();
export const adminContactRouter = Router();

const isTest = env.NODE_ENV === "test";

/** Contact forms are a spam magnet: tight per-IP limit. */
const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isTest ? 10_000 : 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: { message: "Too many messages sent. Try again in a few minutes." } }
});

const contactSchema = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(120, "Name is too long."),
  email: emailSchema,
  role: z.string().trim().max(60).optional(),
  topic: z.string().trim().max(120).optional(),
  message: z
    .string()
    .trim()
    .min(10, "Tell us a little more (at least 10 characters).")
    .max(4000, "Message is too long.")
});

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

/* ------------------------------------------------------------- public form */

contactRouter.post(
  "/",
  contactLimiter,
  h(async (req, res) => {
    const parsed = contactSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid request.");
    }
    const data = parsed.data;

    const created = await prisma.contactMessage.create({
      data: {
        name: data.name,
        email: data.email,
        role: data.role || null,
        topic: data.topic || null,
        message: data.message,
        ip: req.ip ? req.ip.slice(0, 60) : null
      }
    });

    res.status(201);
    return { ok: true as const, id: created.id };
  })
);

/* ------------------------------------------------------------ admin inbox */

adminContactRouter.get(
  "/",
  h(async () => {
    const [items, total] = await Promise.all([
      prisma.contactMessage.findMany({
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          topic: true,
          message: true,
          handledAt: true,
          createdAt: true
        }
      }),
      prisma.contactMessage.count()
    ]);
    return { items, total };
  })
);
