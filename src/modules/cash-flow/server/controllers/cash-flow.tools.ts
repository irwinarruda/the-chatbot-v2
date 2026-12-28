import { toCashFlowTransactionResponse } from "~/modules/cash-flow/contracts/http/cash-flow-mapper";
import { toMonthlyExpenseResponse } from "~/modules/cash-flow/contracts/http/monthly-expense-mapper";
import { addCashFlowSpreadsheetUrl } from "~/modules/cash-flow/contracts/tools/add-cash-flow-spreadsheet-url";
import { addTransaction } from "~/modules/cash-flow/contracts/tools/add-transaction";
import { archiveMonthlyExpense } from "~/modules/cash-flow/contracts/tools/archive-monthly-expense";
import { createMonthlyExpense } from "~/modules/cash-flow/contracts/tools/create-monthly-expense";
import { deleteLastTransaction } from "~/modules/cash-flow/contracts/tools/delete-last-transaction";
import { deleteTransaction } from "~/modules/cash-flow/contracts/tools/delete-transaction";
import { getBankAccounts } from "~/modules/cash-flow/contracts/tools/get-bank-accounts";
import { getBankAccountsStatus } from "~/modules/cash-flow/contracts/tools/get-bank-accounts-status";
import { getEarningCategories } from "~/modules/cash-flow/contracts/tools/get-earning-categories";
import { getExpenseCategories } from "~/modules/cash-flow/contracts/tools/get-expense-categories";
import { getLastTransaction } from "~/modules/cash-flow/contracts/tools/get-last-transaction";
import { getLatestTransactions } from "~/modules/cash-flow/contracts/tools/get-latest-transactions";
import { listMonthlyExpenses } from "~/modules/cash-flow/contracts/tools/list-monthly-expenses";
import { payMonthlyExpense } from "~/modules/cash-flow/contracts/tools/pay-monthly-expense";
import { setMonthlyExpensePaid } from "~/modules/cash-flow/contracts/tools/set-monthly-expense-paid";
import { syncBankAccountBalance } from "~/modules/cash-flow/contracts/tools/sync-bank-account-balance";
import { transferBetweenBankAccounts } from "~/modules/cash-flow/contracts/tools/transfer-between-bank-accounts";
import { updateMonthlyExpense } from "~/modules/cash-flow/contracts/tools/update-monthly-expense";
import { updateTransaction } from "~/modules/cash-flow/contracts/tools/update-transaction";
import { updateTransfer } from "~/modules/cash-flow/contracts/tools/update-transfer";
import type { MonthlyExpenseItemDTO } from "~/modules/cash-flow/domain/monthly-expense-commands";
import type { CashFlowService } from "~/modules/cash-flow/server/services/cash-flow.service";
import type { MonthlyExpenseService } from "~/modules/cash-flow/server/services/monthly-expense.service";
import type { MonthlyExpensePaymentService } from "~/modules/cash-flow/server/services/monthly-expense-payment.service";
import type { TransactionEntryService } from "~/modules/cash-flow/server/services/transaction-entry.service";
import type { AiToolContext } from "~/modules/chat/server/services/tool-executor.service";
import type { ToolRouter } from "~/modules/chat/server/services/tool-router.service";
import type { User } from "~/modules/identity/domain/user";
import { calendarDate } from "~/shared/domain/calendar-date";
import { assertValid } from "~/shared/domain/domain-errors";

export function registerCashFlowTools(
  tools: ToolRouter,
  cashFlowService: CashFlowService,
  monthlyExpenseService: MonthlyExpenseService,
  monthlyExpensePayments: MonthlyExpensePaymentService,
  transactionEntries: TransactionEntryService,
  clock: () => Date,
) {
  async function loadBankAccountBalances(context: AiToolContext) {
    const user = await tools.requireUser(context);
    const bankAccountBalances = await cashFlowService.getBankAccountsStatus(
      requireCashFlowPhone(user),
    );
    return { bankAccountBalances };
  }

  tools.handleForUser(createMonthlyExpense, async (input, user) => {
    const item = await monthlyExpenseService.createMonthlyExpense({
      idUser: user.id,
      name: input.name,
      expectedAmount: input.expected_amount,
      dueDay: input.due_day,
      category: input.category,
      defaultBankAccount: input.default_bank_account,
      month: input.month,
    });
    return {
      message: "Monthly expense created",
      expense: serializeMonthlyExpense(item),
    };
  });
  tools.handleForUser(updateMonthlyExpense, async (input, user) => {
    const item = await monthlyExpenseService.updateMonthlyExpense({
      idUser: user.id,
      id: input.expense_id,
      name: input.name,
      expectedAmount: input.expected_amount,
      clearExpectedAmount: input.clear_expected_amount,
      dueDay: input.due_day,
      clearDueDay: input.clear_due_day,
      category: input.category,
      clearCategory: input.clear_category,
      defaultBankAccount: input.default_bank_account,
      clearDefaultBankAccount: input.clear_default_bank_account,
      month: input.month,
    });
    return {
      message: "Monthly expense updated",
      expense: serializeMonthlyExpense(item),
    };
  });
  tools.handleForUser(
    payMonthlyExpense,
    async (input, user) => {
      const item = await monthlyExpensePayments.payUnpaidFromAccount(
        user.id,
        requireCashFlowPhone(user),
        input.expense_id,
        {
          month: input.month ?? monthlyExpenseService.currentMonth(),
          bankAccount: input.bank_account,
          category: input.category,
          date: input.date,
        },
      );
      return {
        message: "Monthly expense paid",
        expense: serializeMonthlyExpense(item),
      };
    },
    { afterRound: loadBankAccountBalances },
  );
  tools.handleForUser(archiveMonthlyExpense, async (input, user) => {
    await monthlyExpenseService.archiveMonthlyExpense(
      user.id,
      input.expense_id,
    );
    return { message: "Monthly expense archived" };
  });
  tools.handleForUser(listMonthlyExpenses, async (input, user) => {
    const items = await monthlyExpenseService.listMonthlyExpenses(
      user.id,
      input.month,
    );
    const filtered = items.filter((item) => {
      if (!input.status || input.status === "All") return true;
      return input.status === "Paid" ? item.isPaid : !item.isPaid;
    });
    return {
      month: input.month ?? monthlyExpenseService.currentMonth(),
      count: filtered.length,
      expenses: filtered.map((item) => serializeMonthlyExpense(item)),
    };
  });
  tools.handleForUser(setMonthlyExpensePaid, async (input, user) => {
    const item = await monthlyExpenseService.setMonthlyExpensePaid(
      user.id,
      input.expense_id,
      input.is_paid,
      input.month,
    );
    return {
      message: input.is_paid
        ? "Monthly expense marked as paid"
        : "Monthly expense marked as unpaid",
      expense: serializeMonthlyExpense(item),
    };
  });
  tools.handleForUser(addCashFlowSpreadsheetUrl, async (input) => {
    return {
      message:
        "The spreadsheet is not linked yet. The user must open the url and choose the spreadsheet to grant access.",
      url: cashFlowService.createSpreadsheetConnectUrl(input.url),
    };
  });
  tools.handleForUser(getLatestTransactions, async (input, user) => {
    const transactions = await cashFlowService.getAllTransactions(
      requireCashFlowPhone(user),
    );
    const first = Math.max(
      0,
      transactions.length - (input.limit ?? transactions.length),
    );
    const latest = transactions
      .slice(first)
      .map((transaction, index) =>
        toCashFlowTransactionResponse(transaction, first + index),
      );
    return { count: latest.length, transactions: latest };
  });
  tools.handleForUser(getLastTransaction, async (_input, user) => {
    const transaction = await cashFlowService.getLastTransaction(
      requireCashFlowPhone(user),
    );
    return transaction === undefined ? {} : { transaction };
  });
  tools.handleForUser(deleteLastTransaction, async (_input, user) => {
    await cashFlowService.deleteLastTransaction(requireCashFlowPhone(user));
    return { message: "Last transaction deleted" };
  });
  tools.handleForUser(deleteTransaction, async (input, user) => {
    await cashFlowService.deleteTransaction({
      ...input,
      phoneNumber: requireCashFlowPhone(user),
      date: calendarDate(input.date),
    });
    return { message: "Transaction deleted" };
  });
  tools.handleForUser(
    updateTransaction,
    async ({ current, next }, user) => {
      await transactionEntries.correctTransaction({
        phoneNumber: requireCashFlowPhone(user),
        position: current.position,
        current: { ...current, date: calendarDate(current.date) },
        next: { ...next, date: calendarDate(next.date) },
      });
      return { message: "Transaction updated" };
    },
    { afterRound: loadBankAccountBalances },
  );
  tools.handleForUser(
    updateTransfer,
    async ({ transfer_id, ...transfer }, user) => {
      await cashFlowService.transferBetweenBankAccounts(
        {
          ...transfer,
          id: transfer_id,
          phoneNumber: requireCashFlowPhone(user),
          date: calendarDate(transfer.date),
        },
        true,
      );
      return { message: "Transfer updated" };
    },
    { afterRound: loadBankAccountBalances },
  );
  tools.handleForUser(
    addTransaction,
    async (input, user, context) => {
      const entry = await transactionEntries.addTransaction({
        idUser: user.id,
        phoneNumber: requireCashFlowPhone(user),
        type: input.type,
        userMessage: input.user_message,
        value: input.value,
        date: calendarDate(input.date) ?? clock(),
        model: context.model,
        inCallOrder: context.inCallOrder,
        oncePerRound: context.oncePerRound,
      });
      return {
        message: "Transaction added",
        type: input.type,
        category: entry.category,
        bankAccount: entry.bankAccount,
        description: entry.description,
        date: entry.date,
        value: entry.value,
        unpaidMonthlyExpenses: entry.unpaidMonthlyExpenses.map((item) =>
          serializeMonthlyExpense(item),
        ),
      };
    },
    { afterRound: loadBankAccountBalances, isParallelSafe: true },
  );
  tools.handleForUser(
    transferBetweenBankAccounts,
    async (input, user, context) => {
      const transfer = await transactionEntries.transfer({
        idUser: user.id,
        phoneNumber: requireCashFlowPhone(user),
        userMessage: input.user_message,
        value: input.value,
        date: calendarDate(input.date) ?? clock(),
        model: context.model,
        inCallOrder: context.inCallOrder,
        oncePerRound: context.oncePerRound,
      });
      return { message: "Transfer completed successfully", ...transfer };
    },
    { afterRound: loadBankAccountBalances, isParallelSafe: true },
  );
  tools.handleForUser(getExpenseCategories, async (_input, user) => {
    const categories = await cashFlowService.getExpenseCategories(
      requireCashFlowPhone(user),
    );
    return { count: categories.length, categories };
  });
  tools.handleForUser(getEarningCategories, async (_input, user) => {
    const categories = await cashFlowService.getEarningCategories(
      requireCashFlowPhone(user),
    );
    return { count: categories.length, categories };
  });
  tools.handleForUser(getBankAccounts, async (_input, user) => {
    const banks = await cashFlowService.getBankAccount(
      requireCashFlowPhone(user),
    );
    return { count: banks.length, banks };
  });
  tools.handleForUser(getBankAccountsStatus, async (input, user) => {
    const bankAccounts = await cashFlowService.getBankAccountsStatus(
      requireCashFlowPhone(user),
      calendarDate(input.date),
    );
    return { count: bankAccounts.length, bankAccounts };
  });
  tools.handleForUser(
    syncBankAccountBalance,
    async (input, user, context) => {
      await transactionEntries.syncBalance({
        idUser: user.id,
        phoneNumber: requireCashFlowPhone(user),
        userMessage: input.user_message,
        currentBalance: input.current_balance,
        date: calendarDate(input.date) ?? clock(),
        model: context.model,
      });
      return { message: "Bank account balance synced successfully" };
    },
    { afterRound: loadBankAccountBalances },
  );
}

function requireCashFlowPhone(user: User): string {
  assertValid(
    user.phoneNumber,
    "User phone number is required for cash-flow tools",
    "Share your phone number before using spreadsheet-backed financial tools.",
  );
  return user.phoneNumber;
}

function serializeMonthlyExpense(item: MonthlyExpenseItemDTO) {
  const { createdAt, updatedAt, ...expense } = toMonthlyExpenseResponse(item);
  return expense;
}
