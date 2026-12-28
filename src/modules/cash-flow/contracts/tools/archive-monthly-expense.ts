import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const archiveMonthlyExpense = defineTool({
  name: "archive_monthly_expense",
  description: [
    "Remove one recurring bill from the current month on. It cannot be restored, but earlier months keep it.",
    "Use the exact ID returned by list_monthly_expenses. Returns { message }.",
  ].join("\n"),
  inputSchema: z.object({
    expense_id: z
      .string()
      .uuid()
      .describe("Exact bill ID returned by list_monthly_expenses"),
  }),
  mutating: true,
  external: {
    topic: ToolTopic.Bills,
    risk: ToolRisk.Destructive,
    isExternalOnly: true,
  },
});
