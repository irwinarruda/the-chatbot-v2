import type {
  BankAccountStatusDTO,
  TransactionDTO,
} from "./cash-flow-transaction";
import type { CashFlowTransactionType } from "./cash-flow-transaction-type";

export type CashFlowDashboardDTO = {
  transactions: TransactionDTO[];
  bankAccounts: string[];
  expenseCategories: string[];
  earningCategories: string[];
  bankAccountStatuses: BankAccountStatusDTO[];
};

export type CashFlowEntryDTO = {
  phoneNumber: string;
  date: Date;
  value: number;
  category: string;
  description: string;
  bankAccount: string;
};

export type CashFlowAddTransactionDTO = CashFlowEntryDTO & {
  type: CashFlowTransactionType;
};

export type CashFlowDeleteTransactionDTO = CashFlowEntryDTO & {
  position: number;
};

export type CashFlowUpdateTransactionDTO = {
  phoneNumber: string;
  position: number;
  current: Omit<CashFlowEntryDTO, "phoneNumber">;
  next: Omit<CashFlowAddTransactionDTO, "phoneNumber">;
};

export type CashFlowSyncBankAccountBalanceDTO = {
  phoneNumber: string;
  bankAccount: string;
  currentBalance: number;
  category: string;
  description: string;
  date: Date;
};

export type CashFlowTransferDTO = {
  id?: string;
  phoneNumber: string;
  date: Date;
  value: number;
  description: string;
  from: string;
  to: string;
};
