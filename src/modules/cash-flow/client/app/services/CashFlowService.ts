import { container } from "~/client/shared/container";
import { type ApiError, clientError } from "~/client/shared/error/ApiError";
import type {
  AppServices,
  ServiceCreator,
  SetOwn,
} from "~/client/shared/stores/app";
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

export type CashFlowService = {
  cashFlowDashboard: CashFlowDashboardResponseDTO;
  isCashFlowBootstrapping: boolean;
  isCashFlowStale: boolean;
  isCashFlowSubmitting: boolean;
  cashFlowError?: CashFlowErrorCode | ApiError;
  bootstrapCashFlow(): Promise<void>;
  createCashFlowTransaction(
    dto: CreateCashFlowTransactionRequestDTO,
  ): Promise<boolean>;
  syncCashFlowBankAccount(
    dto: SyncCashFlowBankAccountRequestDTO,
  ): Promise<boolean>;
  updateCashFlowTransaction(
    transaction: CashFlowTransactionResponseDTO,
    dto: CreateCashFlowTransactionRequestDTO,
  ): Promise<boolean>;
  deleteCashFlowTransaction(
    transaction: CashFlowTransactionResponseDTO,
  ): Promise<boolean>;
  clearCashFlowError(): void;
  resetCashFlow(): void;
  saveCashFlowTransfer(
    dto: SaveCashFlowTransferRequestDTO,
    isExisting: boolean,
  ): Promise<boolean>;
  deleteCashFlowTransfer(id: string): Promise<boolean>;
  connectCashFlowSpreadsheet(spreadsheetId?: string): Promise<boolean>;
};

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

type CashFlowRequests = {
  generation: number;
  list: number;
};

export const createCashFlowService: ServiceCreator<CashFlowService> = (
  set,
  get,
) => {
  const requests: CashFlowRequests = { generation: 0, list: 0 };

  return {
    ...initialCashFlowState,
    resetCashFlow() {
      requests.generation += 1;
      requests.list += 1;
      set(initialCashFlowState);
    },
    async bootstrapCashFlow() {
      const request = ++requests.list;
      try {
        set({
          isCashFlowBootstrapping: true,
          isCashFlowStale: true,
          cashFlowError: undefined,
        });
        const dashboard = await container.get("ICashFlowRepository").load();
        if (request === requests.list)
          set({ cashFlowDashboard: dashboard, isCashFlowStale: false });
      } catch (error) {
        if (request === requests.list)
          set({ cashFlowError: clientError(error, CashFlowErrorCode.Loading) });
      } finally {
        if (request === requests.list) set({ isCashFlowBootstrapping: false });
      }
    },
    createCashFlowTransaction(dto) {
      return _mutateCashFlow(
        set,
        get,
        requests,
        CashFlowErrorCode.Saving,
        (repository) => repository.create(dto),
      );
    },
    syncCashFlowBankAccount(dto) {
      return _mutateCashFlow(
        set,
        get,
        requests,
        CashFlowErrorCode.Syncing,
        (repository) => repository.sync(dto),
      );
    },
    updateCashFlowTransaction(transaction, dto) {
      return _mutateCashFlow(
        set,
        get,
        requests,
        CashFlowErrorCode.Updating,
        (repository) => repository.updateTransaction(transaction, dto),
      );
    },
    deleteCashFlowTransaction(transaction) {
      return _mutateCashFlow(
        set,
        get,
        requests,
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
      return _mutateCashFlow(
        set,
        get,
        requests,
        CashFlowErrorCode.Saving,
        (repository) =>
          isExisting
            ? repository.replaceTransfer(dto)
            : repository.createTransfer(dto),
      );
    },
    deleteCashFlowTransfer(id) {
      return _mutateCashFlow(
        set,
        get,
        requests,
        CashFlowErrorCode.Deleting,
        (repository) => repository.deleteTransfer(id),
      );
    },
    async connectCashFlowSpreadsheet(spreadsheetId) {
      const { isCashFlowSubmitting } = get();
      if (isCashFlowSubmitting) return false;
      const request = requests.generation;
      try {
        set({ isCashFlowSubmitting: true, cashFlowError: undefined });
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
        return request === requests.generation;
      } catch (error) {
        if (request === requests.generation)
          set({
            cashFlowError: clientError(error, CashFlowErrorCode.Connecting),
          });
        return false;
      } finally {
        if (request === requests.generation)
          set({ isCashFlowSubmitting: false });
      }
    },
    clearCashFlowError() {
      set({ cashFlowError: undefined });
    },
  };
};

async function _mutateCashFlow(
  set: SetOwn<CashFlowService>,
  get: () => AppServices,
  requests: CashFlowRequests,
  errorCode: CashFlowErrorCode,
  send: (repository: ICashFlowRepository) => Promise<void>,
  show?: () => void,
) {
  const { isCashFlowSubmitting } = get();
  if (isCashFlowSubmitting) return false;
  const request = requests.generation;
  requests.list += 1;
  try {
    set({
      isCashFlowBootstrapping: false,
      isCashFlowSubmitting: true,
      cashFlowError: undefined,
    });
    await send(container.get("ICashFlowRepository"));
    if (request !== requests.generation) return false;
    if (show) show();
    await _refreshDashboard(set, requests, CashFlowErrorCode.Refreshing);
    return request === requests.generation;
  } catch (error) {
    if (request !== requests.generation) return false;
    const cashFlowError = clientError(error, errorCode);
    set({ cashFlowError });
    const { isCashFlowStale } = get();
    if (isCashFlowStale) await _refreshDashboard(set, requests, cashFlowError);
    return false;
  } finally {
    if (request === requests.generation) set({ isCashFlowSubmitting: false });
  }
}

async function _refreshDashboard(
  set: SetOwn<CashFlowService>,
  requests: CashFlowRequests,
  failure: CashFlowErrorCode | ApiError,
) {
  const request = ++requests.list;
  set({ isCashFlowBootstrapping: false });
  try {
    const dashboard = await container.get("ICashFlowRepository").load();
    if (request === requests.list)
      set({ cashFlowDashboard: dashboard, isCashFlowStale: false });
  } catch {
    if (request === requests.list) set({ cashFlowError: failure });
  }
}
