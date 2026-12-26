export interface AddTransactionDTO extends TransactionDTO {
  sheetAccessToken: string;
}

export type AddExpenseDTO = AddTransactionDTO;

export type AddEarningDTO = AddTransactionDTO;

export interface SheetConfigDTO {
  sheetId: string;
  sheetAccessToken: string;
}

export interface TransactionDTO {
  sheetId: string;
  transferId?: string;
  paymentId?: string;
  date: Date;
  value: number;
  category: string;
  description: string;
  bankAccount: string;
}

export interface BankAccountStatusDTO {
  bankAccount: string;
  balance: number;
}

export interface CashFlowListsDTO {
  expenseCategories: string[];
  earningCategories: string[];
  bankAccounts: string[];
  transferCategory: string;
}
