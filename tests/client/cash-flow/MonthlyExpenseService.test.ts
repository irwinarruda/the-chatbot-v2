import { describe, expect, test, vi } from "vitest";
import { create } from "zustand";
import type { MonthlyExpenseRepository } from "~/client/modules/cash-flow/app/repositories/MonthlyExpenseRepository";
import {
  createMonthlyExpenseService,
  type MonthlyExpenseService,
} from "~/client/modules/cash-flow/app/services/MonthlyExpenseService";
import { container } from "~/client/shared/container";
import type { MonthlyExpenseDTO } from "~/contracts/http/cash-flow/monthly-expense";
import { createDeferred } from "~/tests/support/create-deferred";

function createExpense(
  patch: Partial<MonthlyExpenseDTO> = {},
): MonthlyExpenseDTO {
  return {
    id: crypto.randomUUID(),
    name: "Rent",
    expectedAmount: 1800,
    dueDay: 5,
    month: "2026-07",
    isPaid: false,
    createdAt: "2026-07-01T12:00:00.000Z",
    updatedAt: "2026-07-01T12:00:00.000Z",
    ...patch,
  };
}

describe("monthlyExpenseSlice", () => {
  test("reduces authoritative create, payment, and archive results", async () => {
    const rent = createExpense();
    const internet = createExpense({ name: "Internet", dueDay: 10 });
    let createdMonth: string | undefined;
    let updatedMonth: string | undefined;
    const listedMonths: Array<string | undefined> = [];
    const service: MonthlyExpenseRepository = {
      async payFromAccount() {
        return rent;
      },
      async list(month) {
        listedMonths.push(month);
        const selectedMonth = month ?? "2026-07";
        return {
          month: selectedMonth,
          expenses: [{ ...rent, month: selectedMonth }],
        };
      },
      async create(dto) {
        createdMonth = dto.month;
        return { ...internet, month: dto.month ?? internet.month };
      },
      async update(_id, dto) {
        updatedMonth = dto.month;
        return {
          ...internet,
          month: dto.month ?? internet.month,
          name: dto.name ?? internet.name,
        };
      },
      async archive() {},
      async setPaid(id, dto) {
        const expense = id === rent.id ? rent : internet;
        return {
          ...expense,
          isPaid: dto.isPaid,
          paidAt: dto.isPaid ? "2026-07-10T12:00:00.000Z" : undefined,
        };
      },
    };
    container.register("MonthlyExpenseRepository", service);
    const store = create<MonthlyExpenseService>()(createMonthlyExpenseService);

    await store.getState().bootstrapMonthlyExpenses("2026-06");
    await store.getState().createMonthlyExpense({ name: "Internet" });
    await store
      .getState()
      .updateMonthlyExpense(internet.id, { expectedAmount: 130 });
    await store.getState().setMonthlyExpensePaid(rent.id, true);
    await store.getState().archiveMonthlyExpense(internet.id);

    expect(store.getState().monthlyExpenseMonth).toBe("2026-06");
    expect(store.getState().monthlyExpenses).toEqual([
      expect.objectContaining({ id: rent.id }),
    ]);
    expect(createdMonth).toBe("2026-06");
    expect(updatedMonth).toBe("2026-06");
    expect(listedMonths).toEqual(["2026-06", "2026-06"]);
    expect(store.getState().isMonthlyExpenseSubmitting).toBe(false);
  });
});

function createService(): MonthlyExpenseRepository {
  return {
    async list(month) {
      return { month: month ?? "2026-07", expenses: [] };
    },
    async create() {
      return createExpense();
    },
    async update() {
      return createExpense();
    },
    async archive() {},
    async setPaid() {
      return createExpense();
    },
    async payFromAccount() {
      return createExpense();
    },
  };
}

describe("monthly expense navigation", () => {
  test("ignores an older month's response and loading completion", async () => {
    const june = createDeferred<{
      month: string;
      expenses: MonthlyExpenseDTO[];
    }>();
    const july = createDeferred<{
      month: string;
      expenses: MonthlyExpenseDTO[];
    }>();
    const service = createService();
    service.list = (month) => {
      if (month === "2026-06") return june.promise;
      return july.promise;
    };
    container.register("MonthlyExpenseRepository", service);
    const store = create<MonthlyExpenseService>()(createMonthlyExpenseService);
    const juneLoad = store.getState().bootstrapMonthlyExpenses("2026-06");
    const julyLoad = store.getState().bootstrapMonthlyExpenses("2026-07");
    june.resolve({
      month: "2026-06",
      expenses: [createExpense({ month: "2026-06" })],
    });
    await juneLoad;
    expect(store.getState().monthlyExpenseMonth).toBe("2026-07");
    expect(store.getState().isMonthlyExpenseBootstrapping).toBe(true);
    july.resolve({ month: "2026-07", expenses: [] });
    await julyLoad;
    expect(store.getState().monthlyExpenses).toEqual([]);
    expect(store.getState().isMonthlyExpenseBootstrapping).toBe(false);
  });

  test.each(["create", "update", "setPaid"] as const)(
    "%s completing after navigation preserves the selected month's expenses",
    async (operation) => {
      const result = createDeferred<MonthlyExpenseDTO>();
      const expense = createExpense({ month: "2026-06" });
      const service = createService();
      service[operation] = () => result.promise;
      container.register("MonthlyExpenseRepository", service);
      const store = create<MonthlyExpenseService>()(
        createMonthlyExpenseService,
      );
      await store.getState().bootstrapMonthlyExpenses("2026-06");
      let mutation: Promise<MonthlyExpenseDTO | undefined>;
      if (operation === "create")
        mutation = store.getState().createMonthlyExpense({ name: "Rent" });
      else if (operation === "update")
        mutation = store
          .getState()
          .updateMonthlyExpense(expense.id, { name: "Rent" });
      else mutation = store.getState().setMonthlyExpensePaid(expense.id, true);
      await store.getState().bootstrapMonthlyExpenses("2026-07");
      result.resolve(expense);
      await mutation;
      expect(store.getState().monthlyExpenseMonth).toBe("2026-07");
      expect(store.getState().monthlyExpenses).toEqual([]);
      expect(store.getState().isMonthlyExpenseSubmitting).toBe(false);
    },
  );

  test("archive refresh cannot restore a month left during the request", async () => {
    const archived = createDeferred<void>();
    const service = createService();
    service.archive = () => archived.promise;
    container.register("MonthlyExpenseRepository", service);
    const store = create<MonthlyExpenseService>()(createMonthlyExpenseService);
    await store.getState().bootstrapMonthlyExpenses("2026-06");
    const mutation = store.getState().archiveMonthlyExpense("rent");
    await store.getState().bootstrapMonthlyExpenses("2026-07");
    archived.resolve(undefined);
    await mutation;
    expect(store.getState().monthlyExpenseMonth).toBe("2026-07");
    expect(store.getState().monthlyExpenses).toEqual([]);
  });
  test("reset ignores an earlier payment even when the same month is reopened", async () => {
    const internet = createExpense({ name: "Internet" });
    const payment = createDeferred<MonthlyExpenseDTO>();
    const service: MonthlyExpenseRepository = {
      async list() {
        return { month: "2026-07", expenses: [internet] };
      },
      async create() {
        return internet;
      },
      async update() {
        return internet;
      },
      async archive() {},
      async payFromAccount() {
        return internet;
      },
      setPaid: () => payment.promise,
    };
    container.register("MonthlyExpenseRepository", service);
    const store = create<MonthlyExpenseService>()(createMonthlyExpenseService);
    await store.getState().bootstrapMonthlyExpenses("2026-07");
    const old = store.getState().setMonthlyExpensePaid(internet.id, true);
    store.getState().resetMonthlyExpenses();
    await store.getState().bootstrapMonthlyExpenses("2026-07");
    payment.resolve({ ...internet, isPaid: true });
    expect(await old).toBeUndefined();
    expect(store.getState().monthlyExpenses[0].isPaid).toBe(false);
  });
});

describe("monthly expense list and write ordering", () => {
  test.each(["list-first", "write-first", "write-failed"] as const)(
    "retains existing bills when the initial load overlaps a create: %s",
    async (order) => {
      const rent = createExpense();
      const internet = createExpense({ name: "Internet", dueDay: 10 });
      const list = createDeferred<{
        month: string;
        expenses: MonthlyExpenseDTO[];
      }>();
      const write = createDeferred<MonthlyExpenseDTO>();
      const service = createService();
      service.list = vi
        .fn<typeof service.list>()
        .mockReturnValueOnce(list.promise)
        .mockResolvedValue({ month: "2026-07", expenses: [rent, internet] });
      service.create = () => write.promise;
      container.register("MonthlyExpenseRepository", service);
      const store = create<MonthlyExpenseService>()(
        createMonthlyExpenseService,
      );
      const loading = store.getState().bootstrapMonthlyExpenses();
      const creating = store
        .getState()
        .createMonthlyExpense({ name: "Internet" });
      expect(store.getState().isMonthlyExpenseBootstrapping).toBe(true);
      if (order === "list-first") {
        list.resolve({ month: "2026-07", expenses: [rent] });
        await loading;
      }
      if (order === "write-failed") write.reject(new Error("Write failed"));
      else write.resolve(internet);
      await creating;
      if (order !== "list-first") {
        list.resolve({ month: "2026-07", expenses: [rent] });
        await loading;
      }
      if (order === "write-failed") {
        expect(store.getState().monthlyExpenses).toEqual([rent]);
        expect(store.getState().monthlyExpenseError).toBe("saving");
      } else expect(store.getState().monthlyExpenses).toEqual([rent, internet]);
      expect(store.getState().monthlyExpenseMonth).toBe("2026-07");
      expect(store.getState().isMonthlyExpenseBootstrapping).toBe(false);
      expect(store.getState().isMonthlyExpenseSubmitting).toBe(false);
    },
  );

  test("keeps a month while it is fetched again and clears it for another month", async () => {
    const july = createExpense();
    const list = vi
      .fn<MonthlyExpenseRepository["list"]>()
      .mockResolvedValueOnce({ month: "2026-07", expenses: [july] })
      .mockRejectedValue(new Error("Offline"));
    container.register("MonthlyExpenseRepository", {
      list,
      create: vi.fn(),
      update: vi.fn(),
      archive: vi.fn(),
      setPaid: vi.fn(),
      payFromAccount: vi.fn(),
    });
    const store = create<MonthlyExpenseService>()(createMonthlyExpenseService);
    await store.getState().bootstrapMonthlyExpenses("2026-07");
    const again = store.getState().bootstrapMonthlyExpenses("2026-07");
    expect(store.getState().monthlyExpenses).toEqual([july]);
    await again;
    expect(store.getState()).toMatchObject({
      monthlyExpenses: [july],
      isMonthlyExpenseStale: true,
    });

    const august = store.getState().bootstrapMonthlyExpenses("2026-08");
    expect(store.getState().monthlyExpenses).toEqual([]);
    await august;
    expect(store.getState()).toMatchObject({
      monthlyExpenses: [],
      monthlyExpenseMonth: "2026-08",
      monthlyExpenseError: "loading",
    });
  });
});
