import { z } from "zod";
import { MonthlyExpenseMonthDTO } from "~/modules/cash-flow/contracts/http/monthly-expense";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const listMonthlyExpenses = defineTool({
  name: "list_monthly_expenses",
  description: [
    "List recurring monthly bills and their paid status for one calendar month.",
    "Use this before marking a bill when its ID is not already available in a recent tool result.",
    "Omit month for the current month. Filter by All, Paid, or Unpaid when useful.",
    "Returns { month, count, expenses }.",
  ].join("\n"),
  inputSchema: z.object({
    month: MonthlyExpenseMonthDTO.describe(
      "Calendar month in YYYY-MM format; omit for the current month",
    ).optional(),
    status: z.enum(["All", "Paid", "Unpaid"]).optional(),
  }),
  mutating: false,
  external: { topic: ToolTopic.Bills, risk: ToolRisk.Read },
});
