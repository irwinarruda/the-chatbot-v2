export type AddTransactionDTO = TransactionDTO & {
  sheetAccessToken: string;
};

export type SheetConfigDTO = {
  sheetId: string;
  sheetAccessToken: string;
};

export type SaveSpreadsheetTransferDTO = SheetConfigDTO & {
  id: string;
  from: string;
  to: string;
  value: number;
  date: Date;
  description: string;
  category: string;
};

export type TransactionDTO = {
  sheetId: string;
  transferId?: string;
  paymentId?: string;
  date: Date;
  value: number;
  category: string;
  description: string;
  bankAccount: string;
};

export type BankAccountStatusDTO = {
  bankAccount: string;
  balance: number;
};

export type CashFlowListsDTO = {
  expenseCategories: string[];
  earningCategories: string[];
  bankAccounts: string[];
  transferCategory: string;
};
