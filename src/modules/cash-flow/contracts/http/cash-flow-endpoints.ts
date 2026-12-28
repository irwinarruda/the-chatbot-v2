import { z } from "zod";
import { defineEndpoint } from "~/shared/contracts/http/endpoint";
import {
  CashFlowDashboardResponseDTO,
  CreateCashFlowTransactionRequestDTO,
  DeleteCashFlowTransactionRequestDTO,
  SyncCashFlowBankAccountRequestDTO,
  UpdateCashFlowTransactionRequestDTO,
} from "./cash-flow";
import {
  CashFlowSpreadsheetPickerResponseDTO,
  ConnectCashFlowSpreadsheetRequestDTO,
} from "./cash-flow-spreadsheet";
import { SaveCashFlowTransferRequestDTO } from "./cash-flow-transfer";

const transactionParams = z.object({
  position: z.coerce.number<string | number>().int().nonnegative(),
});

export const cashFlowEndpoints = {
  getDashboard: defineEndpoint({
    method: "GET",
    path: "/api/v1/web/cash-flow",
    result: CashFlowDashboardResponseDTO,
  }),
  createTransaction: defineEndpoint({
    method: "POST",
    path: "/api/v1/web/cash-flow/transactions",
    body: CreateCashFlowTransactionRequestDTO,
    status: 201,
  }),
  updateTransaction: defineEndpoint({
    method: "PATCH",
    path: "/api/v1/web/cash-flow/transactions/$position",
    params: transactionParams,
    body: UpdateCashFlowTransactionRequestDTO,
  }),
  deleteTransaction: defineEndpoint({
    method: "DELETE",
    path: "/api/v1/web/cash-flow/transactions/$position",
    params: transactionParams,
    body: DeleteCashFlowTransactionRequestDTO,
  }),
  createTransfer: defineEndpoint({
    method: "POST",
    path: "/api/v1/web/cash-flow/transfers",
    body: SaveCashFlowTransferRequestDTO,
    status: 201,
  }),
  replaceTransfer: defineEndpoint({
    method: "PATCH",
    path: "/api/v1/web/cash-flow/transfers/$transferId",
    params: z.object({ transferId: z.string() }),
    body: SaveCashFlowTransferRequestDTO,
  }),
  deleteTransfer: defineEndpoint({
    method: "DELETE",
    path: "/api/v1/web/cash-flow/transfers/$transferId",
    params: z.object({ transferId: z.uuid() }),
  }),
  syncBankAccount: defineEndpoint({
    method: "POST",
    path: "/api/v1/web/cash-flow/sync",
    body: SyncCashFlowBankAccountRequestDTO,
    status: 201,
  }),
  getSpreadsheetPicker: defineEndpoint({
    method: "GET",
    path: "/api/v1/web/cash-flow/spreadsheet",
    result: CashFlowSpreadsheetPickerResponseDTO,
  }),
  connectSpreadsheet: defineEndpoint({
    method: "PUT",
    path: "/api/v1/web/cash-flow/spreadsheet",
    body: ConnectCashFlowSpreadsheetRequestDTO,
    status: 204,
  }),
};
