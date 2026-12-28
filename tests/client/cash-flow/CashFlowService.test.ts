import { describe, expect, test, vi } from "vitest";
import { container } from "~/client/shared/container";
import { ApiError } from "~/client/shared/error/ApiError";
import type { ICashFlowRepository } from "~/modules/cash-flow/client/app/repositories/ICashFlowRepository";
import { createCashFlowService } from "~/modules/cash-flow/client/app/services/CashFlowService";
import type { CashFlowDashboardResponseDTO } from "~/modules/cash-flow/contracts/http/cash-flow";
import { CashFlowTransactionType } from "~/modules/cash-flow/domain/cash-flow-transaction-type";
import { createDeferred } from "~/tests/support/create-deferred";
import { createServiceStore } from "~/tests/support/create-service-store";

function createDashboard(position: number): CashFlowDashboardResponseDTO {
  return {
    transactions: [
      {
        position,
        date: "2026-07-02",
        value: 200,
        type: CashFlowTransactionType.Earning,
        category: "Refund",
        description: "Store refund",
        bankAccount: "NuConta",
      },
    ],
    bankAccounts: ["NuConta"],
    expenseCategories: ["Food"],
    earningCategories: ["Refund"],
    bankAccountStatuses: [{ bankAccount: "NuConta", balance: 200 }],
  };
}

const spreadsheetPort = {
  async getSpreadsheetPicker() {
    return { accessToken: "token", appId: "app", developerKey: "key" };
  },
  async connectSpreadsheet() {},
};

describe("cashFlowSlice", () => {
  test("refreshes authoritative spreadsheet data after every mutation", async () => {
    let loadCount = 0;
    const service: ICashFlowRepository = {
      ...spreadsheetPort,
      async createTransfer() {},
      async replaceTransfer() {},
      async deleteTransfer() {},
      load: vi.fn(async () => createDashboard(loadCount++)),
      create: vi.fn(async () => {}),
      sync: vi.fn(async () => {}),
      updateTransaction: vi.fn(async () => {}),
      deleteTransaction: vi.fn(async () => {}),
    };
    container.register("ICashFlowRepository", service);
    const store = createServiceStore(createCashFlowService);

    await store.getState().bootstrapCashFlow();
    await store.getState().createCashFlowTransaction({
      type: CashFlowTransactionType.Expense,
      date: "2026-07-03",
      value: 50,
      category: "Food",
      description: "Lunch",
      bankAccount: "NuConta",
    });
    await store.getState().syncCashFlowBankAccount({
      date: "2026-07-03",
      currentBalance: 100,
      category: "Refund",
      description: "Balance adjustment",
      bankAccount: "NuConta",
    });
    await store
      .getState()
      .deleteCashFlowTransaction(
        store.getState().cashFlowDashboard.transactions[0],
      );

    expect(service.create).toHaveBeenCalledOnce();
    expect(service.sync).toHaveBeenCalledOnce();
    expect(service.deleteTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ position: 2, description: "Store refund" }),
    );
    expect(service.load).toHaveBeenCalledTimes(4);
    expect(store.getState().cashFlowDashboard.transactions[0]?.position).toBe(
      3,
    );
    expect(store.getState().isCashFlowSubmitting).toBe(false);
  });

  test("edits a shown transaction and reloads the spreadsheet", async () => {
    let loadCount = 0;
    const service: ICashFlowRepository = {
      ...spreadsheetPort,
      async createTransfer() {},
      async replaceTransfer() {},
      async deleteTransfer() {},
      load: vi.fn(async () => createDashboard(loadCount++)),
      async create() {},
      async sync() {},
      updateTransaction: vi.fn(async () => {}),
      async deleteTransaction() {},
    };
    container.register("ICashFlowRepository", service);
    const store = createServiceStore(createCashFlowService);
    await store.getState().bootstrapCashFlow();
    const [refund] = store.getState().cashFlowDashboard.transactions;
    const edited = {
      type: CashFlowTransactionType.Expense,
      date: "2026-07-05",
      value: 80,
      category: "Food",
      description: "Dinner",
      bankAccount: "NuConta",
    };

    const isUpdated = await store
      .getState()
      .updateCashFlowTransaction(refund, edited);

    expect(isUpdated).toBe(true);
    expect(service.updateTransaction).toHaveBeenCalledWith(refund, edited);
    expect(service.load).toHaveBeenCalledTimes(2);
    expect(store.getState().cashFlowDashboard.transactions[0]?.position).toBe(
      1,
    );
  });

  test("reports a failed edit without reloading", async () => {
    const service: ICashFlowRepository = {
      ...spreadsheetPort,
      async createTransfer() {},
      async replaceTransfer() {},
      async deleteTransfer() {},
      load: vi.fn(async () => createDashboard(0)),
      async create() {},
      async sync() {},
      async updateTransaction() {
        throw new Error("spreadsheet changed");
      },
      async deleteTransaction() {},
    };
    container.register("ICashFlowRepository", service);
    const store = createServiceStore(createCashFlowService);
    await store.getState().bootstrapCashFlow();
    const [refund] = store.getState().cashFlowDashboard.transactions;

    const isUpdated = await store.getState().updateCashFlowTransaction(refund, {
      type: CashFlowTransactionType.Earning,
      date: refund.date,
      value: 250,
      category: refund.category,
      description: refund.description,
      bankAccount: refund.bankAccount,
    });

    expect(isUpdated).toBe(false);
    expect(store.getState().cashFlowError).toBe("updating");
    expect(service.load).toHaveBeenCalledOnce();
    expect(store.getState().isCashFlowSubmitting).toBe(false);
  });

  test("keeps a successful mutation distinct from a failed refresh", async () => {
    let loadCount = 0;
    const service: ICashFlowRepository = {
      ...spreadsheetPort,
      async createTransfer() {},
      async replaceTransfer() {},
      async deleteTransfer() {},
      async load() {
        loadCount += 1;
        if (loadCount > 1) throw new ApiError("Google is busy", 429);
        return createDashboard(0);
      },
      async create() {},
      async sync() {},
      async updateTransaction() {},
      async deleteTransaction() {},
    };
    container.register("ICashFlowRepository", service);
    const store = createServiceStore(createCashFlowService);
    await store.getState().bootstrapCashFlow();

    const created = await store.getState().createCashFlowTransaction({
      type: CashFlowTransactionType.Expense,
      date: "2026-07-03",
      value: 50,
      category: "Food",
      description: "Lunch",
      bankAccount: "NuConta",
    });

    expect(created).toBe(true);
    expect(store.getState().cashFlowError).toBe("refreshing");
  });

  test("drops the deleted transaction and moves the rows below it up when the refresh after it fails", async () => {
    let loadCount = 0;
    const [row] = createDashboard(0).transactions;
    const dashboard = {
      ...createDashboard(0),
      transactions: ["Lunch", "Dinner", "Coffee"].map(
        (description, position) => ({ ...row, description, position }),
      ),
    };
    const service: ICashFlowRepository = {
      ...spreadsheetPort,
      async createTransfer() {},
      async replaceTransfer() {},
      async deleteTransfer() {},
      async load() {
        loadCount += 1;
        if (loadCount > 1) throw new Error("refresh failed");
        return dashboard;
      },
      async create() {},
      async sync() {},
      updateTransaction: vi.fn(async () => {}),
      deleteTransaction: vi.fn(async () => {}),
    };
    container.register("ICashFlowRepository", service);
    const store = createServiceStore(createCashFlowService);
    await store.getState().bootstrapCashFlow();

    const [, dinner] = store.getState().cashFlowDashboard.transactions;
    const deleted = await store.getState().deleteCashFlowTransaction(dinner);

    expect(deleted).toBe(true);
    expect(service.deleteTransaction).toHaveBeenCalledWith(dinner);
    expect(
      store
        .getState()
        .cashFlowDashboard.transactions.map(({ description, position }) => [
          description,
          position,
        ]),
    ).toEqual([
      ["Lunch", 0],
      ["Coffee", 1],
    ]);
    expect(store.getState().cashFlowError).toBe("refreshing");
  });
  test("reset stops a pending mutation from refreshing or clearing new loading state", async () => {
    const mutation = createDeferred<void>();
    const dashboard = createDeferred<CashFlowDashboardResponseDTO>();
    const service: ICashFlowRepository = {
      ...spreadsheetPort,
      async create() {},
      async sync() {},
      async updateTransaction() {},
      async deleteTransaction() {},
      async createTransfer() {},
      async replaceTransfer() {},
      deleteTransfer: () => mutation.promise,
      load: vi.fn(() => dashboard.promise),
    };
    container.register("ICashFlowRepository", service);
    const store = createServiceStore(createCashFlowService);
    const old = store.getState().deleteCashFlowTransfer("transfer");
    store.getState().resetCashFlow();
    const loading = store.getState().bootstrapCashFlow();
    mutation.resolve();
    expect(await old).toBe(false);
    expect(service.load).toHaveBeenCalledOnce();
    expect(store.getState().isCashFlowBootstrapping).toBe(true);
    dashboard.resolve(createDashboard(1));
    await loading;
    expect(store.getState().cashFlowDashboard.transactions[0].position).toBe(1);
  });

  test("a late bootstrap cannot overwrite the post-mutation dashboard", async () => {
    const old = createDeferred<CashFlowDashboardResponseDTO>();
    const service: ICashFlowRepository = {
      ...spreadsheetPort,
      async create() {},
      async sync() {},
      async updateTransaction() {},
      async deleteTransaction() {},
      async createTransfer() {},
      async replaceTransfer() {},
      async deleteTransfer() {},
      load: vi
        .fn()
        .mockReturnValueOnce(old.promise)
        .mockResolvedValueOnce(createDashboard(2)),
    };
    container.register("ICashFlowRepository", service);
    const store = createServiceStore(createCashFlowService);
    const loading = store.getState().bootstrapCashFlow();
    await store.getState().deleteCashFlowTransfer("transfer");
    old.resolve(createDashboard(1));
    await loading;
    expect(store.getState().cashFlowDashboard.transactions[0].position).toBe(2);
  });

  test("links the spreadsheet the user picks, opening the picker on the requested file", async () => {
    const pickSpreadsheet = vi.fn(
      async () => "https://docs.google.com/spreadsheets/d/picked/edit",
    );
    const connectSpreadsheet = vi.fn(async () => {});
    container.register("ICashFlowRepository", {
      ...spreadsheetPort,
      async getSpreadsheetPicker() {
        return {
          accessToken: "token",
          appId: "app",
          developerKey: "key",
          spreadsheetId: "linked",
        };
      },
      connectSpreadsheet,
      async createTransfer() {},
      async replaceTransfer() {},
      async deleteTransfer() {},
      load: vi.fn(async () => createDashboard(0)),
      create: vi.fn(async () => {}),
      sync: vi.fn(async () => {}),
      updateTransaction: vi.fn(async () => {}),
      deleteTransaction: vi.fn(async () => {}),
    });
    container.register("ISpreadsheetPickerGateway", { pickSpreadsheet });
    const store = createServiceStore(createCashFlowService);

    await expect(
      store.getState().connectCashFlowSpreadsheet("requested"),
    ).resolves.toBe(true);
    await store.getState().connectCashFlowSpreadsheet();

    expect(pickSpreadsheet).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ spreadsheetId: "requested" }),
    );
    expect(pickSpreadsheet).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ spreadsheetId: "linked" }),
    );
    expect(connectSpreadsheet).toHaveBeenCalledWith(
      "https://docs.google.com/spreadsheets/d/picked/edit",
    );
    expect(store.getState().isCashFlowSubmitting).toBe(false);
  });

  test("links nothing when the user closes the picker, and reports a failed link", async () => {
    const connectSpreadsheet = vi.fn(async () => {
      throw new Error("offline");
    });
    container.register("ICashFlowRepository", {
      ...spreadsheetPort,
      connectSpreadsheet,
      async createTransfer() {},
      async replaceTransfer() {},
      async deleteTransfer() {},
      load: vi.fn(async () => createDashboard(0)),
      create: vi.fn(async () => {}),
      sync: vi.fn(async () => {}),
      updateTransaction: vi.fn(async () => {}),
      deleteTransaction: vi.fn(async () => {}),
    });
    const pickSpreadsheet = vi.fn<() => Promise<string | undefined>>(
      async () => undefined,
    );
    container.register("ISpreadsheetPickerGateway", { pickSpreadsheet });
    const store = createServiceStore(createCashFlowService);

    await expect(store.getState().connectCashFlowSpreadsheet()).resolves.toBe(
      false,
    );
    expect(connectSpreadsheet).not.toHaveBeenCalled();
    expect(store.getState().cashFlowError).toBeUndefined();

    pickSpreadsheet.mockResolvedValue(
      "https://docs.google.com/spreadsheets/d/picked/edit",
    );
    await expect(store.getState().connectCashFlowSpreadsheet()).resolves.toBe(
      false,
    );
    expect(store.getState().cashFlowError).toBe("connecting");
  });

  test("fetches the dashboard again when a failed mutation interrupted its refresh", async () => {
    const interrupted = createDeferred<CashFlowDashboardResponseDTO>();
    container.register("ICashFlowRepository", {
      ...spreadsheetPort,
      async create() {
        throw new Error("Rejected");
      },
      async sync() {},
      async updateTransaction() {},
      async deleteTransaction() {},
      async createTransfer() {},
      async replaceTransfer() {},
      async deleteTransfer() {},
      load: vi
        .fn()
        .mockReturnValueOnce(interrupted.promise)
        .mockResolvedValueOnce(createDashboard(2)),
    });
    const store = createServiceStore(createCashFlowService);
    const loading = store.getState().bootstrapCashFlow();
    await store.getState().createCashFlowTransaction({
      date: "2026-07-02",
      value: 10,
      type: CashFlowTransactionType.Expense,
      category: "Food",
      description: "Lunch",
      bankAccount: "NuConta",
    });
    interrupted.resolve(createDashboard(1));
    await loading;
    expect(store.getState()).toMatchObject({
      cashFlowDashboard: createDashboard(2),
      isCashFlowStale: false,
      cashFlowError: "saving",
    });
  });

  test("does not say a rejected change was saved when the refresh after it fails too", async () => {
    container.register("ICashFlowRepository", {
      ...spreadsheetPort,
      async create() {
        throw new Error("Rejected");
      },
      async sync() {},
      async updateTransaction() {},
      async deleteTransaction() {},
      async createTransfer() {},
      async replaceTransfer() {},
      async deleteTransfer() {},
      async load() {
        throw new Error("Offline");
      },
    });
    const store = createServiceStore(createCashFlowService);
    await store.getState().bootstrapCashFlow();
    await store.getState().createCashFlowTransaction({
      date: "2026-07-02",
      value: 10,
      type: CashFlowTransactionType.Expense,
      category: "Food",
      description: "Lunch",
      bankAccount: "NuConta",
    });
    expect(store.getState()).toMatchObject({
      isCashFlowStale: true,
      cashFlowError: "saving",
    });
  });
});
