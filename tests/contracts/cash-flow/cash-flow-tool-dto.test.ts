import { addTransaction } from "~/modules/cash-flow/contracts/tools/add-transaction";
import { deleteTransaction } from "~/modules/cash-flow/contracts/tools/delete-transaction";
import { transferBetweenBankAccounts } from "~/modules/cash-flow/contracts/tools/transfer-between-bank-accounts";
import { updateMonthlyExpense } from "~/modules/cash-flow/contracts/tools/update-monthly-expense";
import { updateTransfer } from "~/modules/cash-flow/contracts/tools/update-transfer";

const id = "d8749e8c-57a9-4b9c-b6f7-392238f63312";

describe("CashFlowToolDTO", () => {
  test("tool DTOs reject invalid mutating arguments", () => {
    expect(() =>
      addTransaction.inputSchema.parse({
        type: "Expense",
        user_message: "invalid value",
        value: 0,
      }),
    ).toThrow();
    expect(() =>
      transferBetweenBankAccounts.inputSchema.parse({
        user_message: "invalid date",
        value: 10,
        date: "2026-02-30",
      }),
    ).toThrow();
  });

  test("a listed transaction can be sent back whole to identify it", () => {
    const transaction = {
      position: 3,
      date: "2026-09-04",
      value: -40,
      category: "Delivery",
      description: "Pizza",
      bankAccount: "NuConta",
    };
    expect(
      deleteTransaction.inputSchema.parse({
        ...transaction,
        type: "Expense",
        transferId: id,
      }),
    ).toEqual(transaction);
  });

  test("a transfer needs two different accounts", () => {
    const transfer = {
      transfer_id: id,
      from: "NuConta",
      to: "Caju",
      value: 125.5,
      date: "2026-09-04",
      description: "",
    };
    expect(updateTransfer.inputSchema.parse(transfer)).toEqual(transfer);
    expect(
      updateTransfer.inputSchema.safeParse({ ...transfer, to: "NuConta" })
        .success,
    ).toBe(false);
  });

  test("a bill update changes or clears a field, never both and never nothing", () => {
    expect(
      updateMonthlyExpense.inputSchema.parse({
        expense_id: id,
        due_day: 5,
        clear_category: true,
      }),
    ).toEqual({ expense_id: id, due_day: 5, clear_category: true });
    expect(() =>
      updateMonthlyExpense.inputSchema.parse({
        expense_id: id,
        month: "2026-09",
      }),
    ).toThrow("Send at least one field to change");
    expect(() =>
      updateMonthlyExpense.inputSchema.parse({
        expense_id: id,
        due_day: 5,
        clear_due_day: true,
      }),
    ).toThrow("Send a new value or its clear flag, not both");
  });
});
