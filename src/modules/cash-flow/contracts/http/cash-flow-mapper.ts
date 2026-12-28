import type { CashFlowDashboardDTO } from "~/modules/cash-flow/domain/cash-flow-commands";
import { formatCashFlowDate } from "~/modules/cash-flow/domain/cash-flow-date";
import type { TransactionDTO } from "~/modules/cash-flow/domain/cash-flow-transaction";
import { CashFlowTransactionType } from "~/modules/cash-flow/domain/cash-flow-transaction-type";
import {
  type CashFlowDashboardResponseDTO,
  CashFlowTransactionResponseDTO,
} from "./cash-flow";

export function toCashFlowTransactionResponse(
  transaction: TransactionDTO,
  position: number,
): CashFlowTransactionResponseDTO {
  return CashFlowTransactionResponseDTO.parse({
    position,
    transferId: transaction.transferId,
    paymentId: transaction.paymentId,
    date: formatCashFlowDate(transaction.date),
    value: transaction.value,
    type:
      transaction.value < 0
        ? CashFlowTransactionType.Expense
        : CashFlowTransactionType.Earning,
    category: transaction.category,
    description: transaction.description,
    bankAccount: transaction.bankAccount,
  });
}

export function toCashFlowDashboardResponse(
  dashboard: CashFlowDashboardDTO,
): CashFlowDashboardResponseDTO {
  return {
    transactions: dashboard.transactions.map(toCashFlowTransactionResponse),
    bankAccounts: dashboard.bankAccounts,
    expenseCategories: dashboard.expenseCategories,
    earningCategories: dashboard.earningCategories,
    bankAccountStatuses: dashboard.bankAccountStatuses,
  };
}
