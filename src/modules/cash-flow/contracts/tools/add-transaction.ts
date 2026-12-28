import { z } from "zod";
import { CashFlowTransactionType } from "~/modules/cash-flow/domain/cash-flow-transaction-type";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";
import { bankAccountBalancesNote } from "./bank-account-balances-note";

export const addTransaction = defineTool({
  name: "add_transaction",
  description: [
    "Append a transaction specifying its type. Category and bankAccount are automatically resolved via classification using available categories and bank accounts.",
    "For an Expense, the result also includes unpaidMonthlyExpenses for the current month.",
    "Compare the transaction description, user message, value, category, and bank account with those candidates.",
    "If exactly one is a plausible match, finish by calling reply_with_options to ask whether it should be marked paid. Do not mark it automatically.",
    "If several are plausible, ask the user to choose. If none plausibly match, do not mention the checklist.",
    bankAccountBalancesNote,
    "Returns { message, type, category, bankAccount, description, date, value, unpaidMonthlyExpenses, bankAccountBalances }.",
  ].join("\n"),
  inputSchema: z.object({
    type: z
      .enum(CashFlowTransactionType)
      .describe("Transaction type: Expense or Earning"),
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
      .describe("Monetary value (positive number)"),
    date: z.iso
      .date()
      .describe("ISO-8601 date (if not explicit, omit this field)")
      .optional(),
  }),
  mutating: true,
  external: { topic: ToolTopic.Finance, risk: ToolRisk.Write },
});
