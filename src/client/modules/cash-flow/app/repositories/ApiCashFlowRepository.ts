import type { CashFlowRepository } from "~/client/modules/cash-flow/app/repositories/CashFlowRepository";
import { apiClient } from "~/client/shared/app/gateways/ApiClient";
import {
  type CashFlowDashboardResponseDTO,
  CashFlowDashboardResponseDTO as CashFlowDashboardResponseSchema,
  DeleteCashFlowTransactionRequestDTO,
  UpdateCashFlowTransactionRequestDTO,
} from "~/contracts/http/cash-flow/cash-flow";
import { CashFlowSpreadsheetPickerResponseDTO } from "~/contracts/http/cash-flow/cash-flow-spreadsheet";

export function parseCashFlowDashboard(
  data: unknown,
): CashFlowDashboardResponseDTO {
  return CashFlowDashboardResponseSchema.parse(data);
}

export const apiCashFlowRepository: CashFlowRepository = {
  async saveTransfer(dto, replace) {
    let url = "/api/v1/web/cash-flow/transfers";
    let method = "POST";
    if (replace) {
      url += `/${dto.id}`;
      method = "PATCH";
    }
    await apiClient.request(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dto),
    });
  },
  async deleteTransfer(id) {
    await apiClient.request(`/api/v1/web/cash-flow/transfers/${id}`, {
      method: "DELETE",
    });
  },
  async load() {
    const response = await apiClient.request("/api/v1/web/cash-flow");
    return parseCashFlowDashboard(await response.json());
  },

  async create(dto) {
    await apiClient.request("/api/v1/web/cash-flow/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dto),
    });
  },

  async sync(dto) {
    await apiClient.request("/api/v1/web/cash-flow/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dto),
    });
  },

  async updateTransaction(transaction, dto) {
    await apiClient.request(
      `/api/v1/web/cash-flow/transactions/${transaction.position}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          UpdateCashFlowTransactionRequestDTO.parse({
            current: transaction,
            next: dto,
          }),
        ),
      },
    );
  },

  async deleteTransaction(transaction) {
    await apiClient.request(
      `/api/v1/web/cash-flow/transactions/${transaction.position}`,
      {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          DeleteCashFlowTransactionRequestDTO.parse(transaction),
        ),
      },
    );
  },

  async getSpreadsheetPicker() {
    const response = await apiClient.request(
      "/api/v1/web/cash-flow/spreadsheet",
    );
    return CashFlowSpreadsheetPickerResponseDTO.parse(await response.json());
  },

  async connectSpreadsheet(url) {
    await apiClient.request("/api/v1/web/cash-flow/spreadsheet", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
  },
};
