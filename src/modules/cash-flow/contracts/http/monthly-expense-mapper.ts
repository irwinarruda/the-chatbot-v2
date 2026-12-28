import type { MonthlyExpenseItemDTO } from "~/modules/cash-flow/domain/monthly-expense-commands";
import type { MonthlyExpenseResponseDTO } from "./monthly-expense";

export function toMonthlyExpenseResponse({
  expense,
  month,
  isPaid,
  paidAt,
}: MonthlyExpenseItemDTO): MonthlyExpenseResponseDTO {
  return {
    id: expense.id,
    name: expense.name,
    expectedAmount: expense.expectedAmount,
    dueDay: expense.dueDay,
    category: expense.category,
    defaultBankAccount: expense.defaultBankAccount,
    month,
    isPaid,
    paidAt: paidAt?.toISOString(),
    createdAt: expense.createdAt.toISOString(),
    updatedAt: expense.updatedAt.toISOString(),
  };
}
