import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const getBankAccountsStatus = defineTool({
  name: "get_bank_accounts_status",
  description:
    "List bank accounts with nonzero balances for a month. If date is omitted, uses the current date. Returns { count, bankAccounts: [ { bankAccount, balance } ] }.",
  inputSchema: z.object({
    date: z.iso
      .date()
      .describe("Optional ISO-8601 date for the target month")
      .optional(),
  }),
  mutating: false,
  external: { topic: ToolTopic.Finance, risk: ToolRisk.Read },
});
