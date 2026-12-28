import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const updateTransfer = defineTool({
  name: "update_transfer",
  description: [
    "Correct both entries of one transfer together: its accounts, value, date or description.",
    "Send the complete transfer and repeat the fields that do not change, because a change made after you read it is overwritten. In get_latest_transactions the source is the entry with the negative value.",
    "The result includes bankAccountBalances, the current balance of every account.",
    "Returns { message, bankAccountBalances }.",
  ].join("\n"),
  inputSchema: z
    .object({
      transfer_id: z
        .uuid()
        .describe("transferId returned by get_latest_transactions"),
      from: z
        .string()
        .trim()
        .min(1)
        .describe("Exact source account name from get_bank_accounts"),
      to: z
        .string()
        .trim()
        .min(1)
        .describe("Exact destination account name from get_bank_accounts"),
      value: z
        .number()
        .finite()
        .positive()
        .multipleOf(0.01)
        .describe("Amount transferred (positive number)"),
      date: z.iso.date().describe("ISO-8601 date of the transfer"),
      description: z
        .string()
        .trim()
        .max(160)
        .describe("Description of the transfer; may be an empty string"),
    })
    .refine((input) => input.from !== input.to, {
      path: ["to"],
      message: "Choose a different destination account",
    }),
  mutating: true,
  external: {
    topic: ToolTopic.Finance,
    risk: ToolRisk.Write,
    isExternalOnly: true,
  },
});
