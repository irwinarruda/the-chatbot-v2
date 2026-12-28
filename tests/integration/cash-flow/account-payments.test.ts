import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { toCashFlowDashboardResponse } from "~/modules/cash-flow/contracts/http/cash-flow-mapper";
import { CashFlowTransactionType } from "~/modules/cash-flow/domain/cash-flow-transaction-type";
import { MemoryCashFlowSpreadsheetGateway } from "~/modules/cash-flow/server/gateways/memory.cash-flow-spreadsheet";
import { CashFlowSpreadsheetRepository } from "~/modules/cash-flow/server/repositories/cash-flow-spreadsheet.repository";
import { CashFlowService } from "~/modules/cash-flow/server/services/cash-flow.service";
import { MonthlyExpensePaymentService } from "~/modules/cash-flow/server/services/monthly-expense-payment.service";
import { User } from "~/modules/identity/domain/user";
import { NotFoundException } from "~/server/shared/errors/application-errors";
import { ValidationException } from "~/shared/domain/domain-errors";
import { createAppGoogleLoginState } from "~/tests/support/create-app-google-login-state";
import { orquestrator } from "~/tests/support/orchestrator";

const phoneNumber = "5511999999999";
const date = new Date("2026-09-04T12:00:00.000Z");
const month = "2026-09";
const transfer = {
  id: "a5337eac-71f5-4cce-9a4e-f2e4a95d789f",
  phoneNumber,
  from: "NuConta",
  to: "Caju",
  value: 125.5,
  date,
  description: "",
};

let gateway: MemoryCashFlowSpreadsheetGateway;
let cashFlow: CashFlowService;
let bills: typeof orquestrator.monthlyExpenseService;
let payments: MonthlyExpensePaymentService;

async function setupUser() {
  const user = new User("Finance tester", phoneNumber);
  user.bsuid = phoneNumber;
  await orquestrator.userRepository.create(user);
  const state = await createAppGoogleLoginState(
    orquestrator.authService,
    phoneNumber,
  );
  await orquestrator.authService.handleGoogleRedirect(state, "rightCode");
  await cashFlow.addSpreadsheetUrl(
    phoneNumber,
    `https://docs.google.com/spreadsheets/d/${orquestrator.googleSheetsConfig.testSheetId}/edit`,
  );
  return user;
}

async function setupBill() {
  const user = await setupUser();
  const bill = await bills.createMonthlyExpense({
    idUser: user.id,
    name: "Home internet",
    expectedAmount: 120.25,
    month,
  });
  const dto = {
    month,
    bankAccount: "NuConta",
    category: "Telefone, internet e TV",
    date: "2026-09-03",
  };
  return { user, bill, dto };
}

beforeEach(async () => {
  gateway = new MemoryCashFlowSpreadsheetGateway(
    orquestrator.googleSheetsConfig,
  );
  cashFlow = new CashFlowService(
    new CashFlowSpreadsheetRepository(orquestrator.database),
    orquestrator.authService,
    gateway,
    orquestrator.googleSheetsConfig,
    () => new Date(),
  );
  bills = orquestrator.monthlyExpenseService;
  payments = new MonthlyExpensePaymentService(bills, cashFlow);
  gateway.reset();
  await orquestrator.clearDatabase();
});
afterEach(() => {
  gateway.reset();
  vi.restoreAllMocks();
});

describe("Linked transfers", () => {
  test("creates once, edits both entries, and deletes the pair without changing net balance", async () => {
    await setupUser();
    await cashFlow.transferBetweenBankAccounts(transfer);
    await cashFlow.transferBetweenBankAccounts(transfer);
    let dashboard = await cashFlow.getDashboard(phoneNumber, date);
    expect(dashboard.transactions).toHaveLength(2);
    expect(dashboard.transactions.map((item) => item.value)).toEqual([
      -125.5, 125.5,
    ]);
    expect(
      dashboard.bankAccountStatuses.reduce(
        (total, item) => total + item.balance,
        0,
      ),
    ).toBe(0);
    expect(
      toCashFlowDashboardResponse(dashboard).transactions.every(
        (item) => item.transferId === transfer.id,
      ),
    ).toBe(true);

    await cashFlow.transferBetweenBankAccounts(
      {
        ...transfer,
        from: "Caju",
        to: "NuConta",
        value: 75,
        description: "Moved back",
        date: new Date("2026-09-02T12:00:00Z"),
      },
      true,
    );
    dashboard = await cashFlow.getDashboard(phoneNumber, date);
    expect(dashboard.transactions).toMatchObject([
      {
        transferId: transfer.id,
        value: -75,
        bankAccount: "Caju",
        description: "Moved back",
      },
      {
        transferId: transfer.id,
        value: 75,
        bankAccount: "NuConta",
        description: "Moved back",
      },
    ]);
    expect(
      dashboard.bankAccountStatuses.reduce(
        (total, item) => total + item.balance,
        0,
      ),
    ).toBe(0);
    await cashFlow.deleteLastTransaction(phoneNumber);
    expect(await cashFlow.getAllTransactions(phoneNumber)).toEqual([]);
    await cashFlow.deleteTransfer(phoneNumber, transfer.id);
  });

  test("rejects invalid transfers and edits of missing transfers without writes", async () => {
    await setupUser();
    for (const patch of [
      { to: "NuConta" },
      { to: "Missing" },
      { value: 0 },
      { value: Number.NaN },
      { date: new Date("invalid") },
    ]) {
      await expect(
        cashFlow.transferBetweenBankAccounts({ ...transfer, ...patch }),
      ).rejects.toThrow(ValidationException);
    }
    await expect(
      cashFlow.transferBetweenBankAccounts(transfer, true),
    ).rejects.toThrow(ValidationException);
    expect(await cashFlow.getAllTransactions(phoneNumber)).toEqual([]);
  });

  test("deletes an older transfer without touching an unrelated expense", async () => {
    await setupUser();
    await cashFlow.transferBetweenBankAccounts(transfer);
    await cashFlow.addTransaction({
      type: CashFlowTransactionType.Expense,
      phoneNumber,
      date,
      value: 20,
      category: "Delivery",
      description: "Lunch",
      bankAccount: "NuConta",
    });
    await cashFlow.deleteTransfer(phoneNumber, transfer.id);
    expect(await cashFlow.getAllTransactions(phoneNumber)).toMatchObject([
      { description: "Lunch", value: -20 },
    ]);
  });
});

describe("Deleting any transaction", () => {
  async function getShownTransactions() {
    const dashboard = await cashFlow.getDashboard(phoneNumber, date);
    return toCashFlowDashboardResponse(dashboard).transactions;
  }

  function deleteShown(
    transaction: Awaited<ReturnType<typeof getShownTransactions>>[number],
  ) {
    return cashFlow.deleteTransaction({
      ...transaction,
      phoneNumber,
      date: new Date(`${transaction.date}T12:00:00.000Z`),
    });
  }

  async function addExpenses(descriptions: string[]) {
    for (const [index, description] of descriptions.entries()) {
      await cashFlow.addTransaction({
        type: CashFlowTransactionType.Expense,
        phoneNumber,
        date,
        value: 10 + index,
        category: "Delivery",
        description,
        bankAccount: "NuConta",
      });
    }
  }

  test("removes a transaction in the middle and keeps the rest in order", async () => {
    await setupUser();
    await addExpenses(["Lunch", "Dinner", "Coffee"]);
    const [, dinner] = await getShownTransactions();

    await deleteShown(dinner);

    expect(
      (await cashFlow.getAllTransactions(phoneNumber)).map(
        (item) => item.description,
      ),
    ).toEqual(["Lunch", "Coffee"]);
  });

  test("refuses to delete a row that changed since the user saw it", async () => {
    await setupUser();
    await addExpenses(["Lunch", "Dinner"]);
    const [lunch] = await getShownTransactions();
    await deleteShown(lunch);

    await expect(deleteShown(lunch)).rejects.toThrow(ValidationException);
    await expect(
      deleteShown({ ...lunch, position: 0, value: -99 }),
    ).rejects.toThrow(ValidationException);
    expect(
      (await cashFlow.getAllTransactions(phoneNumber)).map(
        (item) => item.description,
      ),
    ).toEqual(["Dinner"]);
  });

  test("removes both entries when the user deletes one side of a transfer", async () => {
    await setupUser();
    await addExpenses(["Lunch"]);
    await cashFlow.transferBetweenBankAccounts(transfer);
    await addExpenses(["Coffee"]);
    const shown = await getShownTransactions();

    await deleteShown(shown[2]);

    expect(
      (await cashFlow.getAllTransactions(phoneNumber)).map(
        (item) => item.description,
      ),
    ).toEqual(["Lunch", "Coffee"]);
  });

  test("refuses to delete one side of a transfer whose other side is gone", async () => {
    await setupUser();
    await cashFlow.transferBetweenBankAccounts(transfer);
    await gateway.deleteTransactions(
      {
        sheetId: orquestrator.googleSheetsConfig.testSheetId,
        sheetAccessToken: "ya29.a0ARrdaM9test_access_token_123456789",
      },
      () => [1],
    );
    const [debit] = await getShownTransactions();

    await expect(
      cashFlow.deleteTransfer(phoneNumber, transfer.id),
    ).rejects.toThrow(ValidationException);
    await expect(deleteShown(debit)).rejects.toThrow(ValidationException);
    expect(await cashFlow.getAllTransactions(phoneNumber)).toMatchObject([
      { transferId: transfer.id, value: -transfer.value },
    ]);
  });

  test("leaves bill payments to the bills page", async () => {
    const { user, bill, dto } = await setupBill();
    await payments.payFromAccount(user.id, phoneNumber, bill.expense.id, dto);
    const [payment] = await getShownTransactions();

    await expect(deleteShown(payment)).rejects.toThrow(ValidationException);
    expect(await cashFlow.getAllTransactions(phoneNumber)).toHaveLength(1);
  });
});

describe("Editing any transaction", () => {
  async function getShownTransactions() {
    const dashboard = await cashFlow.getDashboard(phoneNumber, date);
    return toCashFlowDashboardResponse(dashboard).transactions;
  }

  function editShown(
    transaction: Awaited<ReturnType<typeof getShownTransactions>>[number],
    next: Partial<
      Parameters<CashFlowService["updateTransaction"]>[0]["next"]
    > = {},
  ) {
    return cashFlow.updateTransaction({
      phoneNumber,
      position: transaction.position,
      current: {
        ...transaction,
        date: new Date(`${transaction.date}T12:00:00.000Z`),
      },
      next: {
        type: transaction.type,
        date: new Date(`${transaction.date}T12:00:00.000Z`),
        value: Math.abs(transaction.value),
        category: transaction.category,
        description: transaction.description,
        bankAccount: transaction.bankAccount,
        ...next,
      },
    });
  }

  async function addExpenses(descriptions: string[]) {
    for (const [index, description] of descriptions.entries()) {
      await cashFlow.addTransaction({
        type: CashFlowTransactionType.Expense,
        phoneNumber,
        date,
        value: 10 + index,
        category: "Delivery",
        description,
        bankAccount: "NuConta",
      });
    }
  }

  test("changes every field of a row and keeps it in its place", async () => {
    await setupUser();
    await addExpenses(["Lunch", "Dinner", "Coffee"]);
    const [, dinner] = await getShownTransactions();

    await editShown(dinner, {
      type: "Earning",
      date: new Date("2026-09-10T12:00:00.000Z"),
      value: 42.5,
      category: "Salário",
      description: "Dinner refund",
      bankAccount: "Caju",
    });

    expect(await cashFlow.getAllTransactions(phoneNumber)).toMatchObject([
      { description: "Lunch", value: -10 },
      {
        description: "Dinner refund",
        value: 42.5,
        category: "Salário",
        bankAccount: "Caju",
        date: new Date("2026-09-10T12:00:00.000Z"),
      },
      { description: "Coffee", value: -12 },
    ]);
  });

  test("refuses to edit a row that changed since the user saw it", async () => {
    await setupUser();
    await addExpenses(["Lunch", "Dinner"]);
    const [lunch] = await getShownTransactions();
    await editShown(lunch, { value: 15 });

    await expect(editShown(lunch, { value: 20 })).rejects.toThrow(
      ValidationException,
    );
    await expect(
      editShown({ ...lunch, position: 1 }, { value: 20 }),
    ).rejects.toThrow(ValidationException);
    expect(
      (await cashFlow.getAllTransactions(phoneNumber)).map(
        (item) => item.value,
      ),
    ).toEqual([-15, -11]);
  });

  test("keeps one of two edits of the same row sent at the same time", async () => {
    await setupUser();
    await addExpenses(["Lunch", "Dinner"]);
    const [lunch] = await getShownTransactions();

    const results = await Promise.allSettled([
      editShown(lunch, { value: 15 }),
      editShown(lunch, { value: 20 }),
    ]);

    expect(results.map((result) => result.status).sort()).toEqual([
      "fulfilled",
      "rejected",
    ]);
    const [edited, dinner] = await cashFlow.getAllTransactions(phoneNumber);
    expect([-15, -20]).toContain(edited.value);
    expect(dinner).toMatchObject({ description: "Dinner", value: -11 });
  });

  test("rejects an empty field or a non-positive amount", async () => {
    await setupUser();
    await addExpenses(["Lunch"]);
    const [lunch] = await getShownTransactions();

    await expect(editShown(lunch, { value: 0 })).rejects.toThrow(
      ValidationException,
    );
    await expect(editShown(lunch, { description: " " })).rejects.toThrow(
      ValidationException,
    );
    expect(await cashFlow.getAllTransactions(phoneNumber)).toMatchObject([
      { description: "Lunch", value: -10 },
    ]);
  });

  test("sends one side of a transfer to the transfer editor", async () => {
    await setupUser();
    await cashFlow.transferBetweenBankAccounts(transfer);
    const [debit] = await getShownTransactions();

    await expect(editShown(debit, { value: 1 })).rejects.toThrow(
      ValidationException,
    );
    expect(
      (await cashFlow.getAllTransactions(phoneNumber)).map(
        (item) => item.value,
      ),
    ).toEqual([-transfer.value, transfer.value]);
  });

  test("edits a bill payment as an expense and keeps its bill link", async () => {
    const { user, bill, dto } = await setupBill();
    await payments.payFromAccount(user.id, phoneNumber, bill.expense.id, dto);
    const [payment] = await getShownTransactions();

    await expect(editShown(payment, { type: "Earning" })).rejects.toThrow(
      ValidationException,
    );
    await editShown(payment, { value: 130, description: "Fiber internet" });

    expect(await cashFlow.getAllTransactions(phoneNumber)).toMatchObject([
      {
        paymentId: `${bill.expense.id}:${month}`,
        value: -130,
        description: "Fiber internet",
      },
    ]);
  });
});

describe("Monthly bill bank payments", () => {
  test("creates one expense for concurrent requests, keeps checkbox-only behavior, and isolates months", async () => {
    const { user, bill, dto } = await setupBill();
    await bills.setMonthlyExpensePaid(user.id, bill.expense.id, true, month);
    expect(await cashFlow.getAllTransactions(phoneNumber)).toHaveLength(0);
    await Promise.all(
      [1, 2, 3].map(() =>
        payments.payFromAccount(user.id, phoneNumber, bill.expense.id, dto),
      ),
    );
    expect(await cashFlow.getAllTransactions(phoneNumber)).toMatchObject([
      {
        description: "Home internet",
        value: -120.25,
        bankAccount: "NuConta",
        date: new Date("2026-09-03T12:00:00.000Z"),
      },
    ]);
    expect((await bills.listMonthlyExpenses(user.id, month))[0]).toMatchObject({
      isPaid: true,
      paidAt: new Date("2026-09-03T12:00:00.000Z"),
    });
    await bills.setMonthlyExpensePaid(user.id, bill.expense.id, false, month);
    await payments.payFromAccount(user.id, phoneNumber, bill.expense.id, dto);
    expect(await cashFlow.getAllTransactions(phoneNumber)).toHaveLength(1);
    await payments.payFromAccount(user.id, phoneNumber, bill.expense.id, {
      ...dto,
      month: "2026-10",
      date: "2026-10-03",
    });
    expect(await cashFlow.getAllTransactions(phoneNumber)).toHaveLength(2);
  });

  test("reconciles a provider success followed by a lost response without duplicating the expense or saving the retry's choices", async () => {
    const { user, bill, dto } = await setupBill();
    const original = gateway.addBillPayment.bind(gateway);
    vi.spyOn(gateway, "addBillPayment").mockImplementationOnce(
      async (input) => {
        await original(input);
        throw new Error("Response lost after spreadsheet committed");
      },
    );
    await expect(
      payments.payFromAccount(user.id, phoneNumber, bill.expense.id, dto),
    ).rejects.toThrow("Response lost");
    expect((await bills.listMonthlyExpenses(user.id, month))[0].isPaid).toBe(
      false,
    );
    expect((await cashFlow.getAllTransactions(phoneNumber))[0]).toMatchObject({
      paymentId: `${bill.expense.id}:${month}`,
      bankAccount: "NuConta",
    });
    await payments.payFromAccount(user.id, phoneNumber, bill.expense.id, {
      ...dto,
      bankAccount: "Caju",
      category: "Delivery",
      date: "2026-09-04",
    });
    expect(await cashFlow.getAllTransactions(phoneNumber)).toHaveLength(1);
    expect((await bills.listMonthlyExpenses(user.id, month))[0]).toMatchObject({
      isPaid: true,
      paidAt: new Date("2026-09-03T12:00:00.000Z"),
      expense: {
        category: "Telefone, internet e TV",
        defaultBankAccount: "NuConta",
      },
    });
  });

  test("reuses the spreadsheet payment when marking the checklist fails", async () => {
    const { user, bill, dto } = await setupBill();
    vi.spyOn(bills, "setMonthlyExpensePaid").mockRejectedValueOnce(
      new Error("Database unavailable"),
    );
    await expect(
      payments.payFromAccount(user.id, phoneNumber, bill.expense.id, dto),
    ).rejects.toThrow("Database unavailable");
    await payments.payFromAccount(user.id, phoneNumber, bill.expense.id, dto);
    expect(await cashFlow.getAllTransactions(phoneNumber)).toHaveLength(1);
    expect((await bills.listMonthlyExpenses(user.id, month))[0].isPaid).toBe(
      true,
    );
  });

  test("saves the first payment's category and account to the bill and keeps them for later months", async () => {
    const { user, bill, dto } = await setupBill();
    expect(bill.expense.category).toBeUndefined();
    expect(bill.expense.defaultBankAccount).toBeUndefined();

    const paid = await payments.payFromAccount(
      user.id,
      phoneNumber,
      bill.expense.id,
      dto,
    );

    expect(paid.expense).toMatchObject({
      category: "Telefone, internet e TV",
      defaultBankAccount: "NuConta",
    });
    const [october] = await bills.listMonthlyExpenses(user.id, "2026-10");
    expect(october?.expense).toMatchObject({
      category: "Telefone, internet e TV",
      defaultBankAccount: "NuConta",
    });
    expect((await cashFlow.getAllTransactions(phoneNumber))[0]).toMatchObject({
      category: "Telefone, internet e TV",
    });
  });

  test("keeps the default account when one payment uses another", async () => {
    const { user, bill, dto } = await setupBill();
    await bills.updateMonthlyExpense({
      idUser: user.id,
      id: bill.expense.id,
      defaultBankAccount: "NuConta",
      month,
    });

    const paid = await payments.payFromAccount(
      user.id,
      phoneNumber,
      bill.expense.id,
      { ...dto, bankAccount: "Caju" },
    );

    expect(paid.expense.defaultBankAccount).toBe("NuConta");
    expect((await cashFlow.getAllTransactions(phoneNumber))[0]).toMatchObject({
      bankAccount: "Caju",
    });
  });

  test("replaces a saved category the spreadsheet no longer lists", async () => {
    const { user, bill, dto } = await setupBill();
    await bills.updateMonthlyExpense({
      idUser: user.id,
      id: bill.expense.id,
      category: "Renamed in the spreadsheet",
      month,
    });

    const paid = await payments.payFromAccount(
      user.id,
      phoneNumber,
      bill.expense.id,
      dto,
    );

    expect(paid.expense.category).toBe("Telefone, internet e TV");
  });

  test("saves the payment's choices without freezing the bill's other details in the paid month", async () => {
    const { user, bill, dto } = await setupBill();
    await payments.payFromAccount(user.id, phoneNumber, bill.expense.id, {
      ...dto,
      month: "2026-11",
      date: "2026-11-03",
    });
    await bills.updateMonthlyExpense({
      idUser: user.id,
      id: bill.expense.id,
      expectedAmount: 150,
      month: "2026-10",
    });

    const [november] = await bills.listMonthlyExpenses(user.id, "2026-11");
    expect(november).toMatchObject({
      isPaid: true,
      expense: {
        expectedAmount: 150,
        category: "Telefone, internet e TV",
        defaultBankAccount: "NuConta",
      },
    });
  });

  test("never saves a category the spreadsheet rejects", async () => {
    const { user, bill, dto } = await setupBill();
    await expect(
      payments.payFromAccount(user.id, phoneNumber, bill.expense.id, {
        ...dto,
        category: "Unknown",
      }),
    ).rejects.toThrow(ValidationException);
    const [september] = await bills.listMonthlyExpenses(user.id, month);
    expect(september?.expense.category).toBeUndefined();
    expect(await cashFlow.getAllTransactions(phoneNumber)).toHaveLength(0);
  });

  test("rejects another owner's bill, unknown accounts, and bills without an amount", async () => {
    const { user, bill, dto } = await setupBill();
    const other = await orquestrator.createUser();
    await expect(
      payments.payFromAccount(other.id, phoneNumber, bill.expense.id, dto),
    ).rejects.toThrow(NotFoundException);
    await expect(
      payments.payFromAccount(user.id, phoneNumber, bill.expense.id, {
        ...dto,
        bankAccount: "Unknown",
      }),
    ).rejects.toThrow(ValidationException);
    const variable = await bills.createMonthlyExpense({
      idUser: user.id,
      name: "Variable bill",
      month,
    });
    await expect(
      payments.payFromAccount(user.id, phoneNumber, variable.expense.id, dto),
    ).rejects.toThrow(ValidationException);
    expect(await cashFlow.getAllTransactions(phoneNumber)).toHaveLength(0);
  });
});
