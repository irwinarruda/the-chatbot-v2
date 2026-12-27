import { z } from "zod";
import { CreateMonthlyExpenseRequestDTO } from "~/contracts/http/cash-flow/monthly-expense";

export const CreateMonthlyExpenseToolDTO = z.object({
  name: z.string().trim().min(1).max(160).describe("Short bill name"),
  expected_amount: z
    .number()
    .finite()
    .positive()
    .describe("Expected monthly amount, when known")
    .optional(),
  due_day: z
    .number()
    .int()
    .min(1)
    .max(31)
    .describe("Day of the month when the bill is due, when known")
    .optional(),
  category: CreateMonthlyExpenseRequestDTO.shape.category.describe(
    "Exact expense category from get_expense_categories, when known",
  ),
  default_bank_account:
    CreateMonthlyExpenseRequestDTO.shape.defaultBankAccount.describe(
      "Exact name from get_bank_accounts of the account that usually pays the bill, when known",
    ),
  month: CreateMonthlyExpenseRequestDTO.shape.month.describe(
    "First month of the bill in YYYY-MM format; omit for the current month",
  ),
});

export type CreateMonthlyExpenseToolDTO = z.infer<
  typeof CreateMonthlyExpenseToolDTO
>;
