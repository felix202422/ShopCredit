import { z } from "zod";

export const notificationListQuerySchema = z.object({
  unreadOnly: z.preprocess((value) => value === true || value === "true", z.boolean().default(false)),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export type NotificationListQuery = z.infer<typeof notificationListQuerySchema>;
