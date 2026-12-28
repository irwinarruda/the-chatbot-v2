import { z } from "zod";
import { CreateMonthlyExpenseRequestDTO } from "~/modules/cash-flow/contracts/http/monthly-expense";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const createMonthlyExpense = defineTool({
  name: "create_monthly_expense",
  description: [
    "Create one recurring monthly bill for the authenticated user.",
    "Use this when the user asks to register a fixed or recurring monthly obligation.",
    "The expected amount and due day are optional because bills may vary.",
    "Returns { message, expense }.",
  ].join("\n"),
  inputSchema: z.object({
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
  }),
  mutating: true,
  external: { topic: ToolTopic.Bills, risk: ToolRisk.Write },
});
