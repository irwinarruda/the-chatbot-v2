import type {
  CashFlowDashboardResponseDTO,
  CashFlowTransactionResponseDTO,
  CreateCashFlowTransactionRequestDTO,
  SyncCashFlowBankAccountRequestDTO,
} from "~/modules/cash-flow/contracts/http/cash-flow";
import type { CashFlowSpreadsheetPickerResponseDTO } from "~/modules/cash-flow/contracts/http/cash-flow-spreadsheet";
import type { SaveCashFlowTransferRequestDTO } from "~/modules/cash-flow/contracts/http/cash-flow-transfer";

export interface ICashFlowRepository {
  load(): Promise<CashFlowDashboardResponseDTO>;
  create(dto: CreateCashFlowTransactionRequestDTO): Promise<void>;
  sync(dto: SyncCashFlowBankAccountRequestDTO): Promise<void>;
  updateTransaction(
    transaction: CashFlowTransactionResponseDTO,
    dto: CreateCashFlowTransactionRequestDTO,
  ): Promise<void>;
  deleteTransaction(transaction: CashFlowTransactionResponseDTO): Promise<void>;
  createTransfer(dto: SaveCashFlowTransferRequestDTO): Promise<void>;
  replaceTransfer(dto: SaveCashFlowTransferRequestDTO): Promise<void>;
  deleteTransfer(id: string): Promise<void>;
  getSpreadsheetPicker(): Promise<CashFlowSpreadsheetPickerResponseDTO>;
  connectSpreadsheet(url: string): Promise<void>;
}
