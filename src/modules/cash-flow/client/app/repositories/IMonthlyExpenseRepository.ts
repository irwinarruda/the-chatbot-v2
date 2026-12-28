import type {
  CreateMonthlyExpenseRequestDTO,
  MonthlyExpenseResponseDTO,
  MonthlyExpensesResponseDTO,
  PayMonthlyExpenseRequestDTO,
  SetMonthlyExpensePaidRequestDTO,
  UpdateMonthlyExpenseRequestDTO,
} from "~/modules/cash-flow/contracts/http/monthly-expense";

export interface IMonthlyExpenseRepository {
  list(month?: string): Promise<MonthlyExpensesResponseDTO>;
  create(
    dto: CreateMonthlyExpenseRequestDTO,
  ): Promise<MonthlyExpenseResponseDTO>;
  update(
    id: string,
    dto: UpdateMonthlyExpenseRequestDTO,
  ): Promise<MonthlyExpenseResponseDTO>;
  archive(id: string): Promise<void>;
  payFromAccount(
    id: string,
    dto: PayMonthlyExpenseRequestDTO,
  ): Promise<MonthlyExpenseResponseDTO>;
  setPaid(
    id: string,
    dto: SetMonthlyExpensePaidRequestDTO,
  ): Promise<MonthlyExpenseResponseDTO>;
}
