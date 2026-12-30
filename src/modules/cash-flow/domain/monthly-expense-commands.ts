import type { MonthlyExpense } from "./monthly-expense";

export type MonthlyExpenseItemDTO = {
  expense: MonthlyExpense;
  month: string;
  isPaid: boolean;
  paidAt?: Date;
};

export type UpdateMonthlyExpenseDTO = {
  idUser: string;
  id: string;
  name?: string;
  expectedAmount?: number;
  clearExpectedAmount?: boolean;
  dueDay?: number;
  clearDueDay?: boolean;
  category?: string;
  clearCategory?: boolean;
  defaultBankAccount?: string;
  clearDefaultBankAccount?: boolean;
  month?: string;
};

export type SaveMonthlyExpensePaymentDetailsDTO = {
  idUser: string;
  id: string;
  month: string;
  category?: string;
  defaultBankAccount?: string;
};
