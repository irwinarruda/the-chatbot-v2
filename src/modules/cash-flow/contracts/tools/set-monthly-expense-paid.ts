import { z } from "zod";
import { MonthlyExpenseMonthDTO } from "~/modules/cash-flow/contracts/http/monthly-expense";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const setMonthlyExpensePaid = defineTool({
  name: "set_monthly_expense_paid",
  description: [
    "Mark one recurring bill as paid or unpaid for one calendar month.",
    "Use the exact expense ID returned by list_monthly_expenses or add_transaction.",
    "After an expense transaction suggests a possible bill match, call this only after the user explicitly confirms the match.",
    "Omit month for the current month. Returns { message, expense }.",
  ].join("\n"),
  inputSchema: z.object({
    expense_id: z
      .string()
      .uuid()
      .describe("ID returned by list_monthly_expenses"),
    is_paid: z.boolean().describe("True to mark paid; false to mark unpaid"),
    month: MonthlyExpenseMonthDTO.describe(
      "Calendar month in YYYY-MM format; omit for the current month",
    ).optional(),
  }),
  mutating: true,
  external: { topic: ToolTopic.Bills, risk: ToolRisk.Write },
});
