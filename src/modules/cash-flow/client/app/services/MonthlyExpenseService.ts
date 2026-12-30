import { container } from "~/client/shared/container";
import { type ApiError, clientError } from "~/client/shared/error/ApiError";
import type {
  AppServices,
  ServiceCreator,
  SetOwn,
} from "~/client/shared/stores/app";
import type { IMonthlyExpenseRepository } from "~/modules/cash-flow/client/app/repositories/IMonthlyExpenseRepository";
import type {
  CreateMonthlyExpenseRequestDTO,
  MonthlyExpenseDTO,
  PayMonthlyExpenseRequestDTO,
  UpdateMonthlyExpenseRequestDTO,
} from "~/modules/cash-flow/contracts/http/monthly-expense";

export const MonthlyExpenseErrorCode = {
  Loading: "loading",
  Saving: "saving",
  Deleting: "deleting",
} as const;
export type MonthlyExpenseErrorCode = ValueOf<typeof MonthlyExpenseErrorCode>;

export type MonthlyExpenseService = {
  monthlyExpenses: MonthlyExpenseDTO[];
  monthlyExpenseMonth: string;
  isMonthlyExpenseBootstrapping: boolean;
  isMonthlyExpenseStale: boolean;
  isMonthlyExpenseSubmitting: boolean;
  monthlyExpenseError?: MonthlyExpenseErrorCode | ApiError;
  bootstrapMonthlyExpenses(month?: string): Promise<void>;
  createMonthlyExpense(
    dto: CreateMonthlyExpenseRequestDTO,
  ): Promise<MonthlyExpenseDTO | undefined>;
  updateMonthlyExpense(
    id: string,
    dto: UpdateMonthlyExpenseRequestDTO,
  ): Promise<MonthlyExpenseDTO | undefined>;
  archiveMonthlyExpense(id: string): Promise<boolean>;
  setMonthlyExpensePaid(
    id: string,
    isPaid: boolean,
  ): Promise<MonthlyExpenseDTO | undefined>;
  clearMonthlyExpenseError(): void;
  resetMonthlyExpenses(): void;
  payMonthlyExpenseFromAccount(
    id: string,
    dto: PayMonthlyExpenseRequestDTO,
  ): Promise<MonthlyExpenseDTO | undefined>;
};

const initialMonthlyExpenseState = {
  monthlyExpenses: [],
  monthlyExpenseMonth: "",
  isMonthlyExpenseBootstrapping: false,
  isMonthlyExpenseStale: false,
  isMonthlyExpenseSubmitting: false,
  monthlyExpenseError: undefined,
};

type MonthlyExpenseRequests = {
  generation: number;
  view: number;
  list: number;
};

export const createMonthlyExpenseService: ServiceCreator<
  MonthlyExpenseService
> = (set, get) => {
  const requests: MonthlyExpenseRequests = { generation: 0, view: 0, list: 0 };

  return {
    ...initialMonthlyExpenseState,
    resetMonthlyExpenses() {
      requests.generation += 1;
      requests.view += 1;
      requests.list += 1;
      set(initialMonthlyExpenseState);
    },
    async bootstrapMonthlyExpenses(month) {
      requests.view += 1;
      const { monthlyExpenseMonth } = get();
      if (monthlyExpenseMonth !== month)
        set({ monthlyExpenseMonth: month ?? "", monthlyExpenses: [] });
      await _refreshMonthlyExpenses(set, requests, month);
    },
    createMonthlyExpense(dto) {
      return _saveMonthlyExpense(
        set,
        get,
        requests,
        (repository, month) => repository.create({ ...dto, month }),
        (state, expense) => ({
          monthlyExpenses: _sortMonthlyExpenses([
            ...state.monthlyExpenses.filter((item) => item.id !== expense.id),
            expense,
          ]),
          monthlyExpenseMonth: expense.month,
        }),
      );
    },
    updateMonthlyExpense(id, dto) {
      return _saveMonthlyExpense(
        set,
        get,
        requests,
        (repository, month) => repository.update(id, { ...dto, month }),
        (state, expense) => _replaceMonthlyExpense(state, id, expense),
      );
    },
    async archiveMonthlyExpense(id) {
      const { isMonthlyExpenseSubmitting, monthlyExpenseMonth } = get();
      if (isMonthlyExpenseSubmitting) return false;
      const requestGeneration = requests.generation;
      const requestView = requests.view;
      try {
        set({
          isMonthlyExpenseSubmitting: true,
          monthlyExpenseError: undefined,
        });
        const monthlyExpenseRepository = container.get(
          "IMonthlyExpenseRepository",
        );
        await monthlyExpenseRepository.archive(id);
        if (requestGeneration !== requests.generation) return false;
        const result = await monthlyExpenseRepository.list(
          monthlyExpenseMonth || undefined,
        );
        if (requestGeneration !== requests.generation) return false;
        if (requestView !== requests.view) {
          const { bootstrapMonthlyExpenses, monthlyExpenseMonth } = get();
          await bootstrapMonthlyExpenses(monthlyExpenseMonth || undefined);
          return false;
        }
        requests.list += 1;
        set({
          isMonthlyExpenseBootstrapping: false,
          isMonthlyExpenseStale: false,
          monthlyExpenseMonth: result.month,
          monthlyExpenses: result.expenses,
        });
        return true;
      } catch (error) {
        if (
          requestGeneration !== requests.generation ||
          requestView !== requests.view
        )
          return false;
        set({
          monthlyExpenseError: clientError(
            error,
            MonthlyExpenseErrorCode.Deleting,
          ),
        });
        return false;
      } finally {
        if (requestGeneration === requests.generation)
          set({ isMonthlyExpenseSubmitting: false });
      }
    },
    setMonthlyExpensePaid(id, isPaid) {
      return _saveMonthlyExpense(
        set,
        get,
        requests,
        (repository, month) => repository.setPaid(id, { isPaid, month }),
        (state, expense) => _replaceMonthlyExpense(state, id, expense),
      );
    },
    payMonthlyExpenseFromAccount(id, dto) {
      return _saveMonthlyExpense(
        set,
        get,
        requests,
        (repository) => repository.payFromAccount(id, dto),
        (state, expense) => {
          if (state.monthlyExpenseMonth !== expense.month) return {};
          return _replaceMonthlyExpense(state, id, expense);
        },
      );
    },
    clearMonthlyExpenseError() {
      set({ monthlyExpenseError: undefined });
    },
  };
};

async function _saveMonthlyExpense(
  set: SetOwn<MonthlyExpenseService>,
  get: () => AppServices,
  requests: MonthlyExpenseRequests,
  send: (
    repository: IMonthlyExpenseRepository,
    month?: string,
  ) => Promise<MonthlyExpenseDTO>,
  show: (
    state: MonthlyExpenseService,
    expense: MonthlyExpenseDTO,
  ) => Partial<MonthlyExpenseService>,
): Promise<MonthlyExpenseDTO | undefined> {
  const { isMonthlyExpenseSubmitting, monthlyExpenseMonth } = get();
  if (isMonthlyExpenseSubmitting) return undefined;
  const requestGeneration = requests.generation;
  const previousListRequest = requests.list;
  const requestView = requests.view;
  try {
    set({ isMonthlyExpenseSubmitting: true, monthlyExpenseError: undefined });
    const expense = await send(
      container.get("IMonthlyExpenseRepository"),
      monthlyExpenseMonth || undefined,
    );
    if (requestGeneration !== requests.generation) return undefined;
    if (requestView !== requests.view) {
      const { bootstrapMonthlyExpenses, monthlyExpenseMonth } = get();
      await bootstrapMonthlyExpenses(monthlyExpenseMonth || undefined);
      return undefined;
    }
    const isReconciled = await _reconcileMonthlyExpenses(
      set,
      get,
      requests,
      requestGeneration,
      previousListRequest,
    );
    if (
      requestGeneration !== requests.generation ||
      requestView !== requests.view
    )
      return undefined;
    if (!isReconciled) set((state) => show(state, expense));
    return expense;
  } catch (error) {
    if (
      requestGeneration !== requests.generation ||
      requestView !== requests.view
    )
      return undefined;
    set({
      monthlyExpenseError: clientError(error, MonthlyExpenseErrorCode.Saving),
    });
    return undefined;
  } finally {
    if (requestGeneration === requests.generation)
      set({ isMonthlyExpenseSubmitting: false });
  }
}

async function _reconcileMonthlyExpenses(
  set: SetOwn<MonthlyExpenseService>,
  get: () => AppServices,
  requests: MonthlyExpenseRequests,
  requestGeneration: number,
  previousListRequest: number,
) {
  const { isMonthlyExpenseStale } = get();
  if (!isMonthlyExpenseStale && requests.list === previousListRequest)
    return false;
  do {
    const { monthlyExpenseMonth } = get();
    await _refreshMonthlyExpenses(
      set,
      requests,
      monthlyExpenseMonth || undefined,
    );
    const { isMonthlyExpenseBootstrapping } = get();
    if (!isMonthlyExpenseBootstrapping) break;
  } while (requestGeneration === requests.generation);
  return true;
}

async function _refreshMonthlyExpenses(
  set: SetOwn<MonthlyExpenseService>,
  requests: MonthlyExpenseRequests,
  month?: string,
) {
  const request = ++requests.list;
  try {
    set({
      isMonthlyExpenseBootstrapping: true,
      isMonthlyExpenseStale: true,
      monthlyExpenseError: undefined,
    });
    const result = await container.get("IMonthlyExpenseRepository").list(month);
    if (request !== requests.list) return;
    set({
      monthlyExpenseMonth: result.month,
      monthlyExpenses: result.expenses,
      isMonthlyExpenseStale: false,
    });
  } catch (error) {
    if (request === requests.list)
      set({
        monthlyExpenseError: clientError(
          error,
          MonthlyExpenseErrorCode.Loading,
        ),
      });
  } finally {
    if (request === requests.list)
      set({ isMonthlyExpenseBootstrapping: false });
  }
}

function _replaceMonthlyExpense(
  { monthlyExpenses }: MonthlyExpenseService,
  id: string,
  expense: MonthlyExpenseDTO,
) {
  return {
    monthlyExpenses: _sortMonthlyExpenses(
      monthlyExpenses.map((item) => {
        if (item.id === id) return expense;
        return item;
      }),
    ),
  };
}

function _sortMonthlyExpenses(
  expenses: MonthlyExpenseDTO[],
): MonthlyExpenseDTO[] {
  return [...expenses].sort((first, second) => {
    if (first.isPaid !== second.isPaid) return first.isPaid ? 1 : -1;
    if (first.dueDay === undefined && second.dueDay !== undefined) return 1;
    if (first.dueDay !== undefined && second.dueDay === undefined) return -1;
    if (first.dueDay !== second.dueDay) {
      return (first.dueDay ?? 0) - (second.dueDay ?? 0);
    }
    return first.name.localeCompare(second.name);
  });
}
