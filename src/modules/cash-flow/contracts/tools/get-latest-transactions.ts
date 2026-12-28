import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const getLatestTransactions = defineTool({
  name: "get_latest_transactions",
  description: [
    "Get transactions for the user.",
    "Omit limit to return the full spreadsheet history.",
    "Provide limit to return the most recent N transactions; there is no maximum.",
    "Items are returned oldest-first within the result; the last item is the newest.",
    "value is negative for an Expense. transferId marks the two entries of one transfer, and paymentId marks a bill payment.",
    "Returns { count, transactions: [ { position, date, value, type, category, description, bankAccount, transferId?, paymentId? } ] }.",
  ].join("\n"),
  inputSchema: z.object({
    limit: z
      .number()
      .int()
      .positive()
      .describe(
        "Optional number of most recent transactions to return. Omit to return the full history. There is no maximum.",
      )
      .optional(),
  }),
  mutating: false,
  external: { topic: ToolTopic.Finance, risk: ToolRisk.Read },
});
