import { z } from "zod";

export const ArchiveMonthlyExpenseToolDTO = z.object({
  expense_id: z
    .string()
    .uuid()
    .describe("Exact bill ID returned by list_monthly_expenses"),
});

export type ArchiveMonthlyExpenseToolDTO = z.infer<
  typeof ArchiveMonthlyExpenseToolDTO
>;
