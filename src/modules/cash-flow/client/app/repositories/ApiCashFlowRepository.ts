import type { ApiClient } from "~/client/shared/app/gateways/ApiClient";
import type { ICashFlowRepository } from "~/modules/cash-flow/client/app/repositories/ICashFlowRepository";
import {
  type CashFlowTransactionResponseDTO,
  type CreateCashFlowTransactionRequestDTO,
  DeleteCashFlowTransactionRequestDTO,
  type SyncCashFlowBankAccountRequestDTO,
  UpdateCashFlowTransactionRequestDTO,
} from "~/modules/cash-flow/contracts/http/cash-flow";
import { cashFlowEndpoints } from "~/modules/cash-flow/contracts/http/cash-flow-endpoints";
import type { SaveCashFlowTransferRequestDTO } from "~/modules/cash-flow/contracts/http/cash-flow-transfer";

export class ApiCashFlowRepository implements ICashFlowRepository {
  constructor(private readonly client: ApiClient) {}

  async load() {
    return this.client.call(cashFlowEndpoints.getDashboard, {});
  }

  async create(body: CreateCashFlowTransactionRequestDTO) {
    await this.client.call(cashFlowEndpoints.createTransaction, { body });
  }

  async updateTransaction(
    current: CashFlowTransactionResponseDTO,
    next: CreateCashFlowTransactionRequestDTO,
  ) {
    await this.client.call(cashFlowEndpoints.updateTransaction, {
      params: { position: current.position },
      body: UpdateCashFlowTransactionRequestDTO.parse({ current, next }),
    });
  }

  async deleteTransaction(transaction: CashFlowTransactionResponseDTO) {
    await this.client.call(cashFlowEndpoints.deleteTransaction, {
      params: { position: transaction.position },
      body: DeleteCashFlowTransactionRequestDTO.parse(transaction),
    });
  }

  async createTransfer(body: SaveCashFlowTransferRequestDTO) {
    await this.client.call(cashFlowEndpoints.createTransfer, { body });
  }

  async replaceTransfer(body: SaveCashFlowTransferRequestDTO) {
    await this.client.call(cashFlowEndpoints.replaceTransfer, {
      params: { transferId: body.id },
      body,
    });
  }

  async deleteTransfer(transferId: string) {
    await this.client.call(cashFlowEndpoints.deleteTransfer, {
      params: { transferId },
    });
  }

  async sync(body: SyncCashFlowBankAccountRequestDTO) {
    await this.client.call(cashFlowEndpoints.syncBankAccount, { body });
  }

  async getSpreadsheetPicker() {
    return this.client.call(cashFlowEndpoints.getSpreadsheetPicker, {});
  }

  async connectSpreadsheet(url: string) {
    await this.client.call(cashFlowEndpoints.connectSpreadsheet, {
      body: { url },
    });
  }
}
