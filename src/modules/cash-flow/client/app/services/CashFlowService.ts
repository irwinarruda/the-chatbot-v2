import { container } from "~/client/shared/container";
import { type ApiError, clientError } from "~/client/shared/error/ApiError";
import type { ServiceCreator } from "~/client/shared/stores/app";
import type { ICashFlowRepository } from "~/modules/cash-flow/client/app/repositories/ICashFlowRepository";
import type {
  CashFlowDashboardResponseDTO,
  CashFlowTransactionResponseDTO,
  CreateCashFlowTransactionRequestDTO,
  SyncCashFlowBankAccountRequestDTO,
} from "~/modules/cash-flow/contracts/http/cash-flow";
import type { SaveCashFlowTransferRequestDTO } from "~/modules/cash-flow/contracts/http/cash-flow-transfer";

export const CashFlowErrorCode = {
  Loading: "loading",
  Refreshing: "refreshing",
  Saving: "saving",
  Updating: "updating",
  Syncing: "syncing",
  Deleting: "deleting",
  Connecting: "connecting",
} as const;
export type CashFlowErrorCode = ValueOf<typeof CashFlowErrorCode>;

export interface CashFlowService {
  cashFlowDashboard: CashFlowDashboardResponseDTO;
  isCashFlowBootstrapping: boolean;
  isCashFlowStale: boolean;
  isCashFlowSubmitting: boolean;
  cashFlowError?: CashFlowErrorCode | ApiError;
  bootstrapCashFlow: () => Promise<void>;
  createCashFlowTransaction: (
    dto: CreateCashFlowTransactionRequestDTO,
  ) => Promise<boolean>;
  syncCashFlowBankAccount: (
    dto: SyncCashFlowBankAccountRequestDTO,
  ) => Promise<boolean>;
  updateCashFlowTransaction: (
    transaction: CashFlowTransactionResponseDTO,
    dto: CreateCashFlowTransactionRequestDTO,
  ) => Promise<boolean>;
  deleteCashFlowTransaction: (
    transaction: CashFlowTransactionResponseDTO,
  ) => Promise<boolean>;
  clearCashFlowError: () => void;
  resetCashFlow: () => void;
  saveCashFlowTransfer: (
    dto: SaveCashFlowTransferRequestDTO,
    isExisting: boolean,
  ) => Promise<boolean>;
  deleteCashFlowTransfer: (id: string) => Promise<boolean>;
  connectCashFlowSpreadsheet: (spreadsheetId?: string) => Promise<boolean>;
}

const initialCashFlowState = {
  cashFlowDashboard: {
    transactions: [],
    bankAccounts: [],
    expenseCategories: [],
    earningCategories: [],
    bankAccountStatuses: [],
  },
  isCashFlowBootstrapping: false,
  isCashFlowStale: false,
  isCashFlowSubmitting: false,
  cashFlowError: undefined,
};

export const createCashFlowService: ServiceCreator<CashFlowService> = (
  set,
  get,
) => {
  let generation = 0;
  let listRequest = 0;
  async function refreshDashboard(failure: CashFlowErrorCode | ApiError) {
    const request = ++listRequest;
    set({ isCashFlowBootstrapping: false });
    try {
      const dashboard = await container.get("ICashFlowRepository").load();
      if (request === listRequest)
        set({ cashFlowDashboard: dashboard, isCashFlowStale: false });
    } catch {
      if (request === listRequest) set({ cashFlowError: failure });
    }
  }
  async function mutateCashFlow(
    errorCode: CashFlowErrorCode,
    send: (repository: ICashFlowRepository) => Promise<void>,
    show?: () => void,
  ) {
    const { isCashFlowSubmitting } = get();
    if (isCashFlowSubmitting) return false;
    const request = generation;
    listRequest += 1;
    set({
      isCashFlowBootstrapping: false,
      isCashFlowSubmitting: true,
      cashFlowError: undefined,
    });
    try {
      await send(container.get("ICashFlowRepository"));
      if (request !== generation) return false;
      show?.();
      await refreshDashboard(CashFlowErrorCode.Refreshing);
      return request === generation;
    } catch (error) {
      if (request !== generation) return false;
      const cashFlowError = clientError(error, errorCode);
      set({ cashFlowError });
      const { isCashFlowStale } = get();
      if (isCashFlowStale) await refreshDashboard(cashFlowError);
      return false;
    } finally {
      if (request === generation) set({ isCashFlowSubmitting: false });
    }
  }

  return {
    ...initialCashFlowState,
    resetCashFlow() {
      generation += 1;
      listRequest += 1;
      set(initialCashFlowState);
    },
    async bootstrapCashFlow() {
      const request = ++listRequest;
      set({
        isCashFlowBootstrapping: true,
        isCashFlowStale: true,
        cashFlowError: undefined,
      });
      try {
        const dashboard = await container.get("ICashFlowRepository").load();
        if (request === listRequest)
          set({ cashFlowDashboard: dashboard, isCashFlowStale: false });
      } catch (error) {
        if (request === listRequest)
          set({ cashFlowError: clientError(error, CashFlowErrorCode.Loading) });
      } finally {
        if (request === listRequest) set({ isCashFlowBootstrapping: false });
      }
    },
    createCashFlowTransaction(dto) {
      return mutateCashFlow(CashFlowErrorCode.Saving, (repository) =>
        repository.create(dto),
      );
    },
    syncCashFlowBankAccount(dto) {
      return mutateCashFlow(CashFlowErrorCode.Syncing, (repository) =>
        repository.sync(dto),
      );
    },
    updateCashFlowTransaction(transaction, dto) {
      return mutateCashFlow(CashFlowErrorCode.Updating, (repository) =>
        repository.updateTransaction(transaction, dto),
      );
    },
    deleteCashFlowTransaction(transaction) {
      return mutateCashFlow(
        CashFlowErrorCode.Deleting,
        (repository) => repository.deleteTransaction(transaction),
        () => {
          set((state) => ({
            cashFlowDashboard: {
              ...state.cashFlowDashboard,
              transactions: state.cashFlowDashboard.transactions.flatMap(
                (item) => {
                  if (item.position === transaction.position) return [];
                  if (item.position < transaction.position) return [item];
                  return [{ ...item, position: item.position - 1 }];
                },
              ),
            },
          }));
        },
      );
    },
    saveCashFlowTransfer(dto, isExisting) {
      return mutateCashFlow(CashFlowErrorCode.Saving, (repository) =>
        isExisting
          ? repository.replaceTransfer(dto)
          : repository.createTransfer(dto),
      );
    },
    deleteCashFlowTransfer(id) {
      return mutateCashFlow(CashFlowErrorCode.Deleting, (repository) =>
        repository.deleteTransfer(id),
      );
    },
    async connectCashFlowSpreadsheet(spreadsheetId) {
      const { isCashFlowSubmitting } = get();
      if (isCashFlowSubmitting) return false;
      const request = generation;
      set({ isCashFlowSubmitting: true, cashFlowError: undefined });
      try {
        const repository = container.get("ICashFlowRepository");
        const picker = await repository.getSpreadsheetPicker();
        const url = await container
          .get("ISpreadsheetPickerGateway")
          .pickSpreadsheet({
            ...picker,
            spreadsheetId: spreadsheetId ?? picker.spreadsheetId,
          });
        if (!url) return false;
        await repository.connectSpreadsheet(url);
        return request === generation;
      } catch (error) {
        if (request === generation)
          set({
            cashFlowError: clientError(error, CashFlowErrorCode.Connecting),
          });
        return false;
      } finally {
        if (request === generation) set({ isCashFlowSubmitting: false });
      }
    },
    clearCashFlowError() {
      set({ cashFlowError: undefined });
    },
  };
};
