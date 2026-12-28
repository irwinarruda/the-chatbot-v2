import type { CashFlowDashboardDTO } from "~/modules/cash-flow/domain/cash-flow-commands";
import type {
  AddTransactionDTO,
  BankAccountStatusDTO,
  CashFlowListsDTO,
  SaveSpreadsheetTransferDTO,
  SheetConfigDTO,
  TransactionDTO,
} from "~/modules/cash-flow/domain/cash-flow-transaction";

export interface CashFlowSpreadsheetGateway {
  saveTransfer(
    dto: SaveSpreadsheetTransferDTO,
    shouldReplace: boolean,
  ): Promise<void>;
  addBillPayment(
    dto: AddTransactionDTO & { paymentId: string },
  ): Promise<TransactionDTO>;
  addTransaction(transaction: AddTransactionDTO): Promise<void>;
  updateTransaction(
    sheetConfig: SheetConfigDTO,
    position: number,
    change: (current: TransactionDTO) => TransactionDTO,
  ): Promise<void>;
  deleteTransactions(
    sheetConfig: SheetConfigDTO,
    select: (transactions: TransactionDTO[]) => number[],
  ): Promise<void>;
  getAllTransactions(sheetConfig: SheetConfigDTO): Promise<TransactionDTO[]>;
  getDashboard(
    sheetConfig: SheetConfigDTO,
    date: Date,
  ): Promise<CashFlowDashboardDTO>;
  getLists(sheetConfig: SheetConfigDTO): Promise<CashFlowListsDTO>;
  getBankAccountsStatus(
    sheetConfig: SheetConfigDTO,
    date: Date,
  ): Promise<BankAccountStatusDTO[]>;
}
