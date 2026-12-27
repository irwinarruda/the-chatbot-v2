import { z } from "zod";
import {
  MonthlyExpenseMonthDTO,
  PayMonthlyExpenseRequestDTO,
} from "~/contracts/http/cash-flow/monthly-expense";

export const PayMonthlyExpenseToolDTO = z.object({
  expense_id: z
    .string()
    .uuid()
    .describe("Exact bill ID returned by list_monthly_expenses"),
  bank_account: PayMonthlyExpenseRequestDTO.shape.bankAccount.describe(
    "Exact name from get_bank_accounts of the account that paid the bill",
  ),
  category: PayMonthlyExpenseRequestDTO.shape.category.describe(
    "Exact expense category from get_expense_categories. Send the bill's own category when it has one that is still listed there",
  ),
  date: PayMonthlyExpenseRequestDTO.shape.date.describe(
    "ISO-8601 date of the payment",
  ),
  month: MonthlyExpenseMonthDTO.describe(
    "Month of the bill in YYYY-MM format; omit for the current month",
  ).optional(),
});

export type PayMonthlyExpenseToolDTO = z.infer<typeof PayMonthlyExpenseToolDTO>;
