import { z } from "zod";
import {
  MonthlyExpenseMonthDTO,
  PayMonthlyExpenseRequestDTO,
} from "~/modules/cash-flow/contracts/http/monthly-expense";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const payMonthlyExpense = defineTool({
  name: "pay_monthly_expense",
  description: [
    "Pay one recurring bill from a bank account: records the bill's expected amount as an expense in the spreadsheet and marks the bill as paid for the month.",
    "Use set_monthly_expense_paid instead when the payment is already in the spreadsheet or must not be recorded.",
    "The bill needs an expected amount; set it with update_monthly_expense first when it is missing or different. That also changes the following months, so set the usual amount again from the next month when it is a one-off.",
    "Paying under another category changes the category of the bill itself, and the account becomes its default when it has none.",
    "The recorded expense stays linked to the bill and cannot be deleted by another operation, so confirm the account and amount with the user. A bill already marked as paid for the month is refused.",
    "The result includes bankAccountBalances, the current balance of every account.",
    "Returns { message, expense, bankAccountBalances }.",
  ].join("\n"),
  inputSchema: z.object({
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
  }),
  mutating: true,
  external: {
    topic: ToolTopic.Bills,
    risk: ToolRisk.Write,
    isExternalOnly: true,
  },
});
