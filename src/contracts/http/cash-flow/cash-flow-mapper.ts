import type { CashFlowDashboardDTO } from "~/domain/cash-flow/cash-flow-commands";
import { formatCashFlowDate } from "~/domain/cash-flow/cash-flow-date";
import type { TransactionDTO } from "~/domain/cash-flow/cash-flow-transaction";
import { CashFlowTransactionType } from "~/domain/cash-flow/cash-flow-transaction-type";
import {
  type CashFlowDashboardResponseDTO,
  CashFlowDashboardResponseDTO as CashFlowDashboardResponseSchema,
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
  return CashFlowDashboardResponseSchema.parse({
    transactions: dashboard.transactions.map(toCashFlowTransactionResponse),
    bankAccounts: dashboard.bankAccounts,
    expenseCategories: dashboard.expenseCategories,
    earningCategories: dashboard.earningCategories,
    bankAccountStatuses: dashboard.bankAccountStatuses,
  });
}
