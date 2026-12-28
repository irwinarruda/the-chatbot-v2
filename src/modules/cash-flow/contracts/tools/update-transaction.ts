import { z } from "zod";
import { CreateCashFlowTransactionRequestDTO } from "~/modules/cash-flow/contracts/http/cash-flow";
import { deleteTransaction } from "~/modules/cash-flow/contracts/tools/delete-transaction";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const updateTransaction = defineTool({
  name: "update_transaction",
  description: [
    "Correct one transaction of any date: its type, date, value, category, description or bank account.",
    "current is the transaction exactly as get_latest_transactions returned it, and next is the complete corrected version. The call is refused when the spreadsheet changed since then; read it again and retry.",
    "Use exact names from get_expense_categories, get_earning_categories and get_bank_accounts.",
    "Use update_transfer for an entry with transferId. A bill payment must stay an Expense.",
    "The result includes bankAccountBalances, the current balance of every account.",
    "Returns { message, bankAccountBalances }.",
  ].join("\n"),
  inputSchema: z.object({
    current: deleteTransaction.inputSchema,
    next: CreateCashFlowTransactionRequestDTO.describe(
      "The complete corrected transaction. Repeat the fields that do not change. value is always positive: type says whether it is an Expense or an Earning",
    ),
  }),
  mutating: true,
  external: {
    topic: ToolTopic.Finance,
    risk: ToolRisk.Write,
    isExternalOnly: true,
  },
});
