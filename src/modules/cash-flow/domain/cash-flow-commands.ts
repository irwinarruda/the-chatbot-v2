import type {
  BankAccountStatusDTO,
  TransactionDTO,
} from "./cash-flow-transaction";
import type { CashFlowTransactionType } from "./cash-flow-transaction-type";

export interface CashFlowDashboardDTO {
  transactions: TransactionDTO[];
  bankAccounts: string[];
  expenseCategories: string[];
  earningCategories: string[];
  bankAccountStatuses: BankAccountStatusDTO[];
}

export interface CashFlowEntryDTO {
  phoneNumber: string;
  date: Date;
  value: number;
  category: string;
  description: string;
  bankAccount: string;
}

export interface CashFlowAddTransactionDTO extends CashFlowEntryDTO {
  type: CashFlowTransactionType;
}

export interface CashFlowDeleteTransactionDTO extends CashFlowEntryDTO {
  position: number;
}

export interface CashFlowUpdateTransactionDTO {
  phoneNumber: string;
  position: number;
  current: Omit<CashFlowEntryDTO, "phoneNumber">;
  next: Omit<CashFlowAddTransactionDTO, "phoneNumber">;
}

export interface CashFlowSyncBankAccountBalanceDTO {
  phoneNumber: string;
  bankAccount: string;
  currentBalance: number;
  category: string;
  description: string;
  date: Date;
}

export interface CashFlowTransferDTO {
  id?: string;
  phoneNumber: string;
  date: Date;
  value: number;
  description: string;
  from: string;
  to: string;
}
