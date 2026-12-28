import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";
import { bankAccountBalancesNote } from "./bank-account-balances-note";

export const transferBetweenBankAccounts = defineTool({
  name: "transfer_between_bank_accounts",
  description: [
    "Transfer a fixed amount from one bank account to another. Creates two entries: an expense on the source account and an earning on the destination account. Bank accounts are resolved via classification, while the transfer category is read from the spreadsheet. Use this for credit card payments or any movement of money between accounts.",
    bankAccountBalancesNote,
    "Returns { message, from, to, category, description, date, value, bankAccountBalances }.",
  ].join("\n"),
  inputSchema: z.object({
    user_message: z
      .string()
      .min(1)
      .describe(
        "Full original user message text with all context and nuances; pass exactly what the user sent",
      ),
    value: z
      .number()
      .finite()
      .positive()
      .describe("Amount to transfer (positive number)"),
    date: z.iso
      .date()
      .describe("Optional ISO-8601 date (if not explicit, omit this field)")
      .optional(),
  }),
  mutating: true,
  external: { topic: ToolTopic.Finance, risk: ToolRisk.Write },
});
