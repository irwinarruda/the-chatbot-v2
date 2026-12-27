import { z } from "zod";
import {
  CreateMonthlyExpenseRequestDTO,
  MonthlyExpenseMonthDTO,
} from "~/contracts/http/cash-flow/monthly-expense";

const bill = CreateMonthlyExpenseRequestDTO.shape;

export const UpdateMonthlyExpenseToolDTO = z
  .object({
    expense_id: z
      .string()
      .uuid()
      .describe("Exact bill ID returned by list_monthly_expenses"),
    name: bill.name.describe("New bill name").optional(),
    expected_amount: bill.expectedAmount.describe("New expected amount"),
    clear_expected_amount: z
      .boolean()
      .describe("Set true to remove the expected amount")
      .optional(),
    due_day: bill.dueDay.describe("New due day of the month, from 1 to 31"),
    clear_due_day: z
      .boolean()
      .describe("Set true to remove the due day")
      .optional(),
    category: bill.category.describe(
      "New exact expense category from get_expense_categories",
    ),
    clear_category: z
      .boolean()
      .describe("Set true to remove the category")
      .optional(),
    default_bank_account: bill.defaultBankAccount.describe(
      "New exact name from get_bank_accounts of the account that usually pays the bill",
    ),
    clear_default_bank_account: z
      .boolean()
      .describe("Set true to remove the default bank account")
      .optional(),
    month: MonthlyExpenseMonthDTO.describe(
      "First month the change applies to, in YYYY-MM format; omit for the current month",
    ).optional(),
  })
  .refine(
    (input) =>
      input.name !== undefined ||
      input.expected_amount !== undefined ||
      input.clear_expected_amount === true ||
      input.due_day !== undefined ||
      input.clear_due_day === true ||
      input.category !== undefined ||
      input.clear_category === true ||
      input.default_bank_account !== undefined ||
      input.clear_default_bank_account === true,
    "Send at least one field to change",
  )
  .refine(
    (input) =>
      !(input.expected_amount && input.clear_expected_amount) &&
      !(input.due_day && input.clear_due_day) &&
      !(input.category && input.clear_category) &&
      !(input.default_bank_account && input.clear_default_bank_account),
    "Send a new value or its clear flag, not both",
  );

export type UpdateMonthlyExpenseToolDTO = z.infer<
  typeof UpdateMonthlyExpenseToolDTO
>;
