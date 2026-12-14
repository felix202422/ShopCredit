import { z } from "zod";

export const reportQuerySchema = z.object({
  months: z.coerce.number().int().min(1).max(24).default(6)
});

export type ReportQuery = z.infer<typeof reportQuerySchema>;
