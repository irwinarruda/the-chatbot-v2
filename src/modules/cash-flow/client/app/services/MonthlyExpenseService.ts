import { container } from "~/client/shared/container";
import { type ApiError, clientError } from "~/client/shared/error/ApiError";
import type { ServiceCreator } from "~/client/shared/stores/app";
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

export interface MonthlyExpenseService {
  monthlyExpenses: MonthlyExpenseDTO[];
  monthlyExpenseMonth: string;
  isMonthlyExpenseBootstrapping: boolean;
  isMonthlyExpenseStale: boolean;
  isMonthlyExpenseSubmitting: boolean;
  monthlyExpenseError?: MonthlyExpenseErrorCode | ApiError;
  bootstrapMonthlyExpenses: (month?: string) => Promise<void>;
  createMonthlyExpense: (
    dto: CreateMonthlyExpenseRequestDTO,
  ) => Promise<MonthlyExpenseDTO | undefined>;
  updateMonthlyExpense: (
    id: string,
    dto: UpdateMonthlyExpenseRequestDTO,
  ) => Promise<MonthlyExpenseDTO | undefined>;
  archiveMonthlyExpense: (id: string) => Promise<boolean>;
  setMonthlyExpensePaid: (
    id: string,
    isPaid: boolean,
  ) => Promise<MonthlyExpenseDTO | undefined>;
  clearMonthlyExpenseError: () => void;
  resetMonthlyExpenses: () => void;
  payMonthlyExpenseFromAccount: (
    id: string,
    dto: PayMonthlyExpenseRequestDTO,
  ) => Promise<MonthlyExpenseDTO | undefined>;
}

const initialMonthlyExpenseState = {
  monthlyExpenses: [],
  monthlyExpenseMonth: "",
  isMonthlyExpenseBootstrapping: false,
  isMonthlyExpenseStale: false,
  isMonthlyExpenseSubmitting: false,
  monthlyExpenseError: undefined,
};

export const createMonthlyExpenseService: ServiceCreator<
  MonthlyExpenseService
> = (set, get) => {
  let generation = 0;
  let view = 0;
  let listRequest = 0;
  async function refreshMonthlyExpenses(month?: string) {
    const request = ++listRequest;
    set({
      isMonthlyExpenseBootstrapping: true,
      isMonthlyExpenseStale: true,
      monthlyExpenseError: undefined,
    });
    try {
      const result = await container
        .get("IMonthlyExpenseRepository")
        .list(month);
      if (request !== listRequest) return;
      set({
        monthlyExpenseMonth: result.month,
        monthlyExpenses: result.expenses,
        isMonthlyExpenseStale: false,
      });
    } catch (error) {
      if (request === listRequest)
        set({
          monthlyExpenseError: clientError(
            error,
            MonthlyExpenseErrorCode.Loading,
          ),
        });
    } finally {
      if (request === listRequest)
        set({ isMonthlyExpenseBootstrapping: false });
    }
  }
  async function reconcileMonthlyExpenses(
    requestGeneration: number,
    previousListRequest: number,
  ) {
    const { isMonthlyExpenseStale } = get();
    if (!isMonthlyExpenseStale && listRequest === previousListRequest)
      return false;
    do {
      const { monthlyExpenseMonth } = get();
      await refreshMonthlyExpenses(monthlyExpenseMonth || undefined);
      const { isMonthlyExpenseBootstrapping } = get();
      if (!isMonthlyExpenseBootstrapping) break;
    } while (requestGeneration === generation);
    return true;
  }
  async function saveMonthlyExpense(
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
    const requestGeneration = generation;
    const previousListRequest = listRequest;
    const requestView = view;
    set({ isMonthlyExpenseSubmitting: true, monthlyExpenseError: undefined });
    try {
      const expense = await send(
        container.get("IMonthlyExpenseRepository"),
        monthlyExpenseMonth || undefined,
      );
      if (requestGeneration !== generation) return undefined;
      if (requestView !== view) {
        const { bootstrapMonthlyExpenses, monthlyExpenseMonth } = get();
        await bootstrapMonthlyExpenses(monthlyExpenseMonth || undefined);
        return undefined;
      }
      const isReconciled = await reconcileMonthlyExpenses(
        requestGeneration,
        previousListRequest,
      );
      if (requestGeneration !== generation || requestView !== view)
        return undefined;
      if (!isReconciled) set((state) => show(state, expense));
      return expense;
    } catch (error) {
      if (requestGeneration !== generation || requestView !== view)
        return undefined;
      set({
        monthlyExpenseError: clientError(error, MonthlyExpenseErrorCode.Saving),
      });
      return undefined;
    } finally {
      if (requestGeneration === generation)
        set({ isMonthlyExpenseSubmitting: false });
    }
  }
  return {
    ...initialMonthlyExpenseState,
    resetMonthlyExpenses() {
      generation += 1;
      view += 1;
      listRequest += 1;
      set(initialMonthlyExpenseState);
    },
    async bootstrapMonthlyExpenses(month) {
      view += 1;
      const { monthlyExpenseMonth } = get();
      if (monthlyExpenseMonth !== month)
        set({ monthlyExpenseMonth: month ?? "", monthlyExpenses: [] });
      await refreshMonthlyExpenses(month);
    },
    createMonthlyExpense(dto) {
      return saveMonthlyExpense(
        (repository, month) => repository.create({ ...dto, month }),
        (state, expense) => ({
          monthlyExpenses: sortMonthlyExpenses([
            ...state.monthlyExpenses.filter((item) => item.id !== expense.id),
            expense,
          ]),
          monthlyExpenseMonth: expense.month,
        }),
      );
    },
    updateMonthlyExpense(id, dto) {
      return saveMonthlyExpense(
        (repository, month) => repository.update(id, { ...dto, month }),
        (state, expense) => replaceMonthlyExpense(state, id, expense),
      );
    },
    async archiveMonthlyExpense(id) {
      const { isMonthlyExpenseSubmitting, monthlyExpenseMonth } = get();
      if (isMonthlyExpenseSubmitting) return false;
      const requestGeneration = generation;
      const requestView = view;
      set({
        isMonthlyExpenseSubmitting: true,
        monthlyExpenseError: undefined,
      });
      try {
        const monthlyExpenseRepository = container.get(
          "IMonthlyExpenseRepository",
        );
        await monthlyExpenseRepository.archive(id);
        if (requestGeneration !== generation) return false;
        const result = await monthlyExpenseRepository.list(
          monthlyExpenseMonth || undefined,
        );
        if (requestGeneration !== generation) return false;
        if (requestView !== view) {
          const { bootstrapMonthlyExpenses, monthlyExpenseMonth } = get();
          await bootstrapMonthlyExpenses(monthlyExpenseMonth || undefined);
          return false;
        }
        listRequest += 1;
        set({
          isMonthlyExpenseBootstrapping: false,
          isMonthlyExpenseStale: false,
          monthlyExpenseMonth: result.month,
          monthlyExpenses: result.expenses,
        });
        return true;
      } catch (error) {
        if (requestGeneration !== generation || requestView !== view)
          return false;
        set({
          monthlyExpenseError: clientError(
            error,
            MonthlyExpenseErrorCode.Deleting,
          ),
        });
        return false;
      } finally {
        if (requestGeneration === generation)
          set({ isMonthlyExpenseSubmitting: false });
      }
    },
    setMonthlyExpensePaid(id, isPaid) {
      return saveMonthlyExpense(
        (repository, month) => repository.setPaid(id, { isPaid, month }),
        (state, expense) => replaceMonthlyExpense(state, id, expense),
      );
    },
    payMonthlyExpenseFromAccount(id, dto) {
      return saveMonthlyExpense(
        (repository) => repository.payFromAccount(id, dto),
        (state, expense) => {
          if (state.monthlyExpenseMonth !== expense.month) return {};
          return replaceMonthlyExpense(state, id, expense);
        },
      );
    },
    clearMonthlyExpenseError() {
      set({ monthlyExpenseError: undefined });
    },
  };
};

function replaceMonthlyExpense(
  { monthlyExpenses }: MonthlyExpenseService,
  id: string,
  expense: MonthlyExpenseDTO,
) {
  return {
    monthlyExpenses: sortMonthlyExpenses(
      monthlyExpenses.map((item) => {
        if (item.id === id) return expense;
        return item;
      }),
    ),
  };
}

function sortMonthlyExpenses(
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
