import { z } from "zod";

export const reportSortSchema = z.enum(["clicks", "impressions", "ctr", "position"]);
export const reportDirectionSchema = z.enum(["asc", "desc"]);

export const reportQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  sort: reportSortSchema.default("clicks"),
  direction: reportDirectionSchema.default("desc"),
  search: z.string().trim().max(200).default(""),
});

export type ReportQueryParams = z.infer<typeof reportQuerySchema>;
