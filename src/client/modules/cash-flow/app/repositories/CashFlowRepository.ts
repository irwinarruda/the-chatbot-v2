import type {
  CashFlowDashboardResponseDTO,
  CashFlowTransactionResponseDTO,
  CreateCashFlowTransactionRequestDTO,
  SyncCashFlowBankAccountRequestDTO,
} from "~/contracts/http/cash-flow/cash-flow";
import type { CashFlowSpreadsheetPickerResponseDTO } from "~/contracts/http/cash-flow/cash-flow-spreadsheet";
import type { SaveCashFlowTransferRequestDTO } from "~/contracts/http/cash-flow/cash-flow-transfer";

export interface CashFlowRepository {
  load(): Promise<CashFlowDashboardResponseDTO>;
  create(dto: CreateCashFlowTransactionRequestDTO): Promise<void>;
  sync(dto: SyncCashFlowBankAccountRequestDTO): Promise<void>;
  updateTransaction(
    transaction: CashFlowTransactionResponseDTO,
    dto: CreateCashFlowTransactionRequestDTO,
  ): Promise<void>;
  deleteTransaction(transaction: CashFlowTransactionResponseDTO): Promise<void>;
  saveTransfer(
    dto: SaveCashFlowTransferRequestDTO,
    replace: boolean,
  ): Promise<void>;
  deleteTransfer(id: string): Promise<void>;
  getSpreadsheetPicker(): Promise<CashFlowSpreadsheetPickerResponseDTO>;
  connectSpreadsheet(url: string): Promise<void>;
}
