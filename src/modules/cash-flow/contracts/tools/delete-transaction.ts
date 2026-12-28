import { CashFlowTransactionResponseDTO } from "~/modules/cash-flow/contracts/http/cash-flow";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const deleteTransaction = defineTool({
  name: "delete_transaction",
  description: [
    "Permanently delete one transaction of any date. Deleting an entry with transferId deletes both entries of the transfer. A transfer without transferId is two separate transactions: find and delete each one.",
    "Send the transaction exactly as get_latest_transactions returned it. The call is refused when the spreadsheet changed since then; read it again and retry.",
    "Positions shift after a delete, so read the transactions again before deleting another one. A bill payment cannot be deleted.",
    "Returns { message }.",
  ].join("\n"),
  inputSchema: CashFlowTransactionResponseDTO.pick({
    position: true,
    date: true,
    value: true,
    category: true,
    description: true,
    bankAccount: true,
  }).describe(
    "The transaction exactly as get_latest_transactions returned it, with its signed value",
  ),
  mutating: true,
  external: {
    topic: ToolTopic.Finance,
    risk: ToolRisk.Destructive,
    isExternalOnly: true,
  },
});
