import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";
import { bankAccountBalancesNote } from "./bank-account-balances-note";

export const syncBankAccountBalance = defineTool({
  name: "sync_bank_account_balance",
  description: [
    "Reconcile a bank account's tracked balance with the real balance reported by the user. Automatically computes the difference and creates an earning (if money appeared, e.g. interest) or expense (if money disappeared) transaction to bring the spreadsheet in sync. Bank account, category, and description are automatically resolved via classification.",
    bankAccountBalancesNote,
    "Returns { message, bankAccountBalances }.",
  ].join("\n"),
  inputSchema: z.object({
    user_message: z
      .string()
      .min(1)
      .describe(
        "Full original user message text with all context and nuances; pass exactly what the user sent",
      ),
    current_balance: z
      .number()
      .finite()
      .describe(
        "The real current balance of the bank account as reported by the user",
      ),
    date: z.iso
      .date()
      .describe("Optional ISO-8601 date (if not explicit, omit this field)")
      .optional(),
  }),
  mutating: true,
  external: { topic: ToolTopic.Finance, risk: ToolRisk.Write },
});
