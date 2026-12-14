import { z } from "zod";

export const receiptListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  shopId: z.string().trim().min(1).optional(),
  accountId: z.string().trim().min(1).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export type ReceiptListQuery = z.infer<typeof receiptListQuerySchema>;
