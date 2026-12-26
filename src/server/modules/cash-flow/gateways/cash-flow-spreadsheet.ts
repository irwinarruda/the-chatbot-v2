import type { SaveSpreadsheetTransferDTO } from "~/contracts/http/cash-flow/cash-flow-transfer";
import type { CashFlowDashboardDTO } from "~/domain/cash-flow/cash-flow-commands";
import type {
  AddEarningDTO,
  AddExpenseDTO,
  AddTransactionDTO,
  BankAccountStatusDTO,
  CashFlowListsDTO,
  SheetConfigDTO,
  TransactionDTO,
} from "~/domain/cash-flow/cash-flow-transaction";

export type { CashFlowDashboardDTO } from "~/domain/cash-flow/cash-flow-commands";
export type {
  AddEarningDTO,
  AddExpenseDTO,
  AddTransactionDTO,
  BankAccountStatusDTO,
  CashFlowListsDTO,
  SheetConfigDTO,
  TransactionDTO,
} from "~/domain/cash-flow/cash-flow-transaction";

export interface CashFlowSpreadsheetGateway {
  saveTransfer(
    dto: SaveSpreadsheetTransferDTO,
    replace: boolean,
  ): Promise<void>;
  addBillPayment(
    dto: AddExpenseDTO & { paymentId: string },
  ): Promise<TransactionDTO>;

  addTransaction(transaction: AddTransactionDTO): Promise<void>;
  addExpense(expense: AddExpenseDTO): Promise<void>;
  addEarning(earning: AddEarningDTO): Promise<void>;
  updateTransaction(
    sheetConfig: SheetConfigDTO,
    position: number,
    change: (current: TransactionDTO) => TransactionDTO,
  ): Promise<void>;
  deleteTransactions(
    sheetConfig: SheetConfigDTO,
    select: (transactions: TransactionDTO[]) => number[],
  ): Promise<void>;
  getSpreadsheetIdByUrl(url: string): string;
  getAllTransactions(sheetConfig: SheetConfigDTO): Promise<TransactionDTO[]>;
  getLatestTransactions(
    sheetConfig: SheetConfigDTO,
    limit: number,
  ): Promise<TransactionDTO[]>;
  getLastTransaction(
    sheetConfig: SheetConfigDTO,
  ): Promise<TransactionDTO | undefined>;
  getDashboard(
    sheetConfig: SheetConfigDTO,
    date?: Date,
  ): Promise<CashFlowDashboardDTO>;
  getLists(sheetConfig: SheetConfigDTO): Promise<CashFlowListsDTO>;
  getBankAccountsStatus(
    sheetConfig: SheetConfigDTO,
    date?: Date,
  ): Promise<BankAccountStatusDTO[]>;
}
