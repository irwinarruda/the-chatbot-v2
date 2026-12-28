import { z } from "zod";
import {
  CreateMonthlyExpenseRequestDTO,
  MonthlyExpenseMonthDTO,
} from "~/modules/cash-flow/contracts/http/monthly-expense";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

const bill = CreateMonthlyExpenseRequestDTO.shape;

export const updateMonthlyExpense = defineTool({
  name: "update_monthly_expense",
  description: [
    "Change one recurring bill: its name, expected amount, due day, category or default bank account. Send only the fields that change.",
    "The change applies from month until the next month that already has its own version of the bill; repeat it for that month when it must change too. Earlier months keep the bill as it was.",
    "Use the exact ID returned by list_monthly_expenses. Returns { message, expense }.",
  ].join("\n"),
  inputSchema: z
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
    ),
  mutating: true,
  external: {
    topic: ToolTopic.Bills,
    risk: ToolRisk.Write,
    isExternalOnly: true,
  },
});
