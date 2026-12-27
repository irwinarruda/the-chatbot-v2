import { toCashFlowTransactionResponse } from "~/contracts/http/cash-flow/cash-flow-mapper";
import { AddCashFlowSpreadsheetUrlToolDTO } from "~/contracts/tools/cash-flow/add-cash-flow-spreadsheet-url";
import { AddTransactionToolDTO } from "~/contracts/tools/cash-flow/add-transaction";
import { ArchiveMonthlyExpenseToolDTO } from "~/contracts/tools/cash-flow/archive-monthly-expense";
import { CreateMonthlyExpenseToolDTO } from "~/contracts/tools/cash-flow/create-monthly-expense";
import { DeleteTransactionToolDTO } from "~/contracts/tools/cash-flow/delete-transaction";
import { GetBankAccountsStatusToolDTO } from "~/contracts/tools/cash-flow/get-bank-accounts-status";
import { GetLatestTransactionsToolDTO } from "~/contracts/tools/cash-flow/get-latest-transactions";
import { ListMonthlyExpensesToolDTO } from "~/contracts/tools/cash-flow/list-monthly-expenses";
import { PayMonthlyExpenseToolDTO } from "~/contracts/tools/cash-flow/pay-monthly-expense";
import { PhoneNumberToolDTO } from "~/contracts/tools/cash-flow/phone-number";
import { SetMonthlyExpensePaidToolDTO } from "~/contracts/tools/cash-flow/set-monthly-expense-paid";
import { SyncBankAccountBalanceToolDTO } from "~/contracts/tools/cash-flow/sync-bank-account-balance";
import { TransferBetweenBankAccountsToolDTO } from "~/contracts/tools/cash-flow/transfer-between-bank-accounts";
import { UpdateMonthlyExpenseToolDTO } from "~/contracts/tools/cash-flow/update-monthly-expense";
import { UpdateTransactionToolDTO } from "~/contracts/tools/cash-flow/update-transaction";
import { UpdateTransferToolDTO } from "~/contracts/tools/cash-flow/update-transfer";
import type { MonthlyExpenseItemDTO } from "~/domain/cash-flow/monthly-expense-commands";
import { ToolRisk, ToolTopic } from "~/domain/chat/tool-exposure";
import type { User } from "~/domain/identity/user";
import { ValidationException } from "~/domain/shared/domain-errors";
import type { CashFlowService } from "~/server/modules/cash-flow/services/cash-flow.service";
import type { MonthlyExpenseService } from "~/server/modules/cash-flow/services/monthly-expense.service";
import type { MonthlyExpensePaymentService } from "~/server/modules/cash-flow/services/monthly-expense-payment.service";
import type { TransactionEntryService } from "~/server/modules/cash-flow/services/transaction-entry.service";
import {
  type AiToolContext,
  parseToolDate,
  type RegisteredTool,
  requireToolUser,
} from "~/server/modules/chat/services/tool-executor.service";
import type { AuthService } from "~/server/modules/identity/services/auth.service";

export function createCashFlowTools(
  auth: AuthService,
  cashFlowService: CashFlowService,
  monthlyExpenseService: MonthlyExpenseService,
  monthlyExpensePayments: MonthlyExpensePaymentService,
  transactionEntries: TransactionEntryService,
): RegisteredTool[] {
  async function loadBankAccountBalances(context: AiToolContext) {
    const user = await requireToolUser(auth, context);
    const bankAccountBalances = await cashFlowService.getBankAccountsStatus(
      requireCashFlowPhone(user),
    );
    return { bankAccountBalances };
  }

  return [
    {
      name: "create_monthly_expense",
      description: [
        "Create one recurring monthly bill for the authenticated user.",
        "Use this when the user asks to register a fixed or recurring monthly obligation.",
        "The expected amount and due day are optional because bills may vary.",
        "Returns { message, expense }.",
      ].join("\n"),
      inputSchema: CreateMonthlyExpenseToolDTO,
      mutating: true,
      external: { topic: ToolTopic.Bills, risk: ToolRisk.Write },
      run: async (args, context) => {
        const input = CreateMonthlyExpenseToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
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
      },
    },
    {
      name: "update_monthly_expense",
      description: [
        "Change one recurring bill: its name, expected amount, due day, category or default bank account. Send only the fields that change.",
        "The change applies from month until the next month that already has its own version of the bill; repeat it for that month when it must change too. Earlier months keep the bill as it was.",
        "Use the exact ID returned by list_monthly_expenses. Returns { message, expense }.",
      ].join("\n"),
      inputSchema: UpdateMonthlyExpenseToolDTO,
      mutating: true,
      external: {
        topic: ToolTopic.Bills,
        risk: ToolRisk.Write,
        isExternalOnly: true,
      },
      run: async (args, context) => {
        const input = UpdateMonthlyExpenseToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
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
      },
    },
    {
      name: "pay_monthly_expense",
      description: [
        "Pay one recurring bill from a bank account: records the bill's expected amount as an expense in the spreadsheet and marks the bill as paid for the month.",
        "Use set_monthly_expense_paid instead when the payment is already in the spreadsheet or must not be recorded.",
        "The bill needs an expected amount; set it with update_monthly_expense first when it is missing or different. That also changes the following months, so set the usual amount again from the next month when it is a one-off.",
        "Paying under another category changes the category of the bill itself, and the account becomes its default when it has none.",
        "The recorded expense stays linked to the bill and cannot be deleted by another operation, so confirm the account and amount with the user. A bill already marked as paid for the month is refused.",
        "The result includes bankAccountBalances, the current balance of every account.",
        "Returns { message, expense, bankAccountBalances }.",
      ].join("\n"),
      inputSchema: PayMonthlyExpenseToolDTO,
      mutating: true,
      external: {
        topic: ToolTopic.Bills,
        risk: ToolRisk.Write,
        isExternalOnly: true,
      },
      afterRound: loadBankAccountBalances,
      run: async (args, context) => {
        const input = PayMonthlyExpenseToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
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
    },
    {
      name: "archive_monthly_expense",
      description: [
        "Remove one recurring bill from the current month on. It cannot be restored, but earlier months keep it.",
        "Use the exact ID returned by list_monthly_expenses. Returns { message }.",
      ].join("\n"),
      inputSchema: ArchiveMonthlyExpenseToolDTO,
      mutating: true,
      external: {
        topic: ToolTopic.Bills,
        risk: ToolRisk.Destructive,
        isExternalOnly: true,
      },
      run: async (args, context) => {
        const input = ArchiveMonthlyExpenseToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
        await monthlyExpenseService.archiveMonthlyExpense(
          user.id,
          input.expense_id,
        );
        return { message: "Monthly expense archived" };
      },
    },
    {
      name: "list_monthly_expenses",
      description: [
        "List recurring monthly bills and their paid status for one calendar month.",
        "Use this before marking a bill when its ID is not already available in a recent tool result.",
        "Omit month for the current month. Filter by All, Paid, or Unpaid when useful.",
        "Returns { month, count, expenses }.",
      ].join("\n"),
      inputSchema: ListMonthlyExpensesToolDTO,
      mutating: false,
      external: { topic: ToolTopic.Bills, risk: ToolRisk.Read },
      run: async (args, context) => {
        const input = ListMonthlyExpensesToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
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
      },
    },
    {
      name: "set_monthly_expense_paid",
      description: [
        "Mark one recurring bill as paid or unpaid for one calendar month.",
        "Use the exact expense ID returned by list_monthly_expenses or add_transaction.",
        "After an expense transaction suggests a possible bill match, call this only after the user explicitly confirms the match.",
        "Omit month for the current month. Returns { message, expense }.",
      ].join("\n"),
      inputSchema: SetMonthlyExpensePaidToolDTO,
      mutating: true,
      external: { topic: ToolTopic.Bills, risk: ToolRisk.Write },
      run: async (args, context) => {
        const input = SetMonthlyExpensePaidToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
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
      },
    },
    {
      name: "add_cash_flow_spreadsheet_url",
      description:
        "Start linking a Google financial planning spreadsheet to the user, or replacing the linked one. The app can only open a spreadsheet after the user grants access to that file, so this does not link it yet: it returns { message, url }. Send the url to the user and ask them to open it and choose the spreadsheet. Fails if the URL is invalid.",
      inputSchema: AddCashFlowSpreadsheetUrlToolDTO,
      mutating: false,
      external: { topic: ToolTopic.Finance, risk: ToolRisk.Write },
      run: async (args, context) => {
        const input = AddCashFlowSpreadsheetUrlToolDTO.parse(args);
        await requireToolUser(auth, context);
        return {
          message:
            "The spreadsheet is not linked yet. The user must open the url and choose the spreadsheet to grant access.",
          url: cashFlowService.createSpreadsheetConnectUrl(input.url),
        };
      },
    },
    {
      name: "get_latest_transactions",
      description: [
        "Get transactions for the user.",
        "Omit limit to return the full spreadsheet history.",
        "Provide limit to return the most recent N transactions; there is no maximum.",
        "Items are returned oldest-first within the result; the last item is the newest.",
        "value is negative for an Expense. transferId marks the two entries of one transfer, and paymentId marks a bill payment.",
        "Returns { count, transactions: [ { position, date, value, type, category, description, bankAccount, transferId?, paymentId? } ] }.",
      ].join("\n"),
      inputSchema: GetLatestTransactionsToolDTO,
      mutating: false,
      external: { topic: ToolTopic.Finance, risk: ToolRisk.Read },
      run: async (args, context) => {
        const input = GetLatestTransactionsToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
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
      },
    },
    {
      name: "get_last_transaction",
      description:
        "Get the most recently appended transaction. Returns { transaction? }.",
      inputSchema: PhoneNumberToolDTO,
      mutating: false,
      external: { topic: ToolTopic.Finance, risk: ToolRisk.Read },
      run: async (args, context) => {
        PhoneNumberToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
        const transaction = await cashFlowService.getLastTransaction(
          requireCashFlowPhone(user),
        );
        return transaction === undefined ? {} : { transaction };
      },
    },
    {
      name: "delete_last_transaction",
      description:
        "Delete the last (most recent) transaction. Returns { message }.",
      inputSchema: PhoneNumberToolDTO,
      mutating: true,
      external: { topic: ToolTopic.Finance, risk: ToolRisk.Destructive },
      run: async (args, context) => {
        PhoneNumberToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
        await cashFlowService.deleteLastTransaction(requireCashFlowPhone(user));
        return { message: "Last transaction deleted" };
      },
    },
    {
      name: "delete_transaction",
      description: [
        "Permanently delete one transaction of any date. Deleting an entry with transferId deletes both entries of the transfer. A transfer without transferId is two separate transactions: find and delete each one.",
        "Send the transaction exactly as get_latest_transactions returned it. The call is refused when the spreadsheet changed since then; read it again and retry.",
        "Positions shift after a delete, so read the transactions again before deleting another one. A bill payment cannot be deleted.",
        "Returns { message }.",
      ].join("\n"),
      inputSchema: DeleteTransactionToolDTO,
      mutating: true,
      external: {
        topic: ToolTopic.Finance,
        risk: ToolRisk.Destructive,
        isExternalOnly: true,
      },
      run: async (args, context) => {
        const input = DeleteTransactionToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
        await cashFlowService.deleteTransaction({
          ...input,
          phoneNumber: requireCashFlowPhone(user),
          date: parseToolDate(input.date),
        });
        return { message: "Transaction deleted" };
      },
    },
    {
      name: "update_transaction",
      description: [
        "Correct one transaction of any date: its type, date, value, category, description or bank account.",
        "current is the transaction exactly as get_latest_transactions returned it, and next is the complete corrected version. The call is refused when the spreadsheet changed since then; read it again and retry.",
        "Use exact names from get_expense_categories, get_earning_categories and get_bank_accounts.",
        "Use update_transfer for an entry with transferId. A bill payment must stay an Expense.",
        "The result includes bankAccountBalances, the current balance of every account.",
        "Returns { message, bankAccountBalances }.",
      ].join("\n"),
      inputSchema: UpdateTransactionToolDTO,
      mutating: true,
      external: {
        topic: ToolTopic.Finance,
        risk: ToolRisk.Write,
        isExternalOnly: true,
      },
      afterRound: loadBankAccountBalances,
      run: async (args, context) => {
        const { current, next } = UpdateTransactionToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
        await transactionEntries.correctTransaction({
          phoneNumber: requireCashFlowPhone(user),
          position: current.position,
          current: { ...current, date: parseToolDate(current.date) },
          next: { ...next, date: parseToolDate(next.date) },
        });
        return { message: "Transaction updated" };
      },
    },
    {
      name: "update_transfer",
      description: [
        "Correct both entries of one transfer together: its accounts, value, date or description.",
        "Send the complete transfer and repeat the fields that do not change, because a change made after you read it is overwritten. In get_latest_transactions the source is the entry with the negative value.",
        "The result includes bankAccountBalances, the current balance of every account.",
        "Returns { message, bankAccountBalances }.",
      ].join("\n"),
      inputSchema: UpdateTransferToolDTO,
      mutating: true,
      external: {
        topic: ToolTopic.Finance,
        risk: ToolRisk.Write,
        isExternalOnly: true,
      },
      afterRound: loadBankAccountBalances,
      run: async (args, context) => {
        const { transfer_id, ...transfer } = UpdateTransferToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
        await cashFlowService.transferBetweenBankAccounts(
          {
            ...transfer,
            id: transfer_id,
            phoneNumber: requireCashFlowPhone(user),
            date: parseToolDate(transfer.date),
          },
          true,
        );
        return { message: "Transfer updated" };
      },
    },
    {
      name: "add_transaction",
      description: [
        "Append a transaction specifying its type. Category and bankAccount are automatically resolved via classification using available categories and bank accounts.",
        "For an Expense, the result also includes unpaidMonthlyExpenses for the current month.",
        "Compare the transaction description, user message, value, category, and bank account with those candidates.",
        "If exactly one is a plausible match, finish by calling reply_with_options to ask whether it should be marked paid. Do not mark it automatically.",
        "If several are plausible, ask the user to choose. If none plausibly match, do not mention the checklist.",
        bankAccountBalancesNote,
        "Returns { message, type, category, bankAccount, description, date, value, unpaidMonthlyExpenses, bankAccountBalances }.",
      ].join("\n"),
      inputSchema: AddTransactionToolDTO,
      mutating: true,
      external: { topic: ToolTopic.Finance, risk: ToolRisk.Write },
      isParallelSafe: true,
      afterRound: loadBankAccountBalances,
      run: async (args, context) => {
        const input = AddTransactionToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
        const entry = await transactionEntries.addTransaction({
          idUser: user.id,
          phoneNumber: requireCashFlowPhone(user),
          type: input.type,
          userMessage: input.user_message,
          value: input.value,
          date: parseToolDate(input.date) ?? new Date(),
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
    },
    {
      name: "transfer_between_bank_accounts",
      description: [
        "Transfer a fixed amount from one bank account to another. Creates two entries: an expense on the source account and an earning on the destination account. Bank accounts are resolved via classification, while the transfer category is read from the spreadsheet. Use this for credit card payments or any movement of money between accounts.",
        bankAccountBalancesNote,
        "Returns { message, from, to, category, description, date, value, bankAccountBalances }.",
      ].join("\n"),
      inputSchema: TransferBetweenBankAccountsToolDTO,
      mutating: true,
      external: { topic: ToolTopic.Finance, risk: ToolRisk.Write },
      isParallelSafe: true,
      afterRound: loadBankAccountBalances,
      run: async (args, context) => {
        const input = TransferBetweenBankAccountsToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
        const transfer = await transactionEntries.transfer({
          idUser: user.id,
          phoneNumber: requireCashFlowPhone(user),
          userMessage: input.user_message,
          value: input.value,
          date: parseToolDate(input.date) ?? new Date(),
          model: context.model,
          inCallOrder: context.inCallOrder,
          oncePerRound: context.oncePerRound,
        });
        return { message: "Transfer completed successfully", ...transfer };
      },
    },
    {
      name: "get_expense_categories",
      description: "List expense categories. Returns { count, categories }.",
      inputSchema: PhoneNumberToolDTO,
      mutating: false,
      external: { topic: ToolTopic.Finance, risk: ToolRisk.Read },
      run: async (args, context) => {
        PhoneNumberToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
        const categories = await cashFlowService.getExpenseCategories(
          requireCashFlowPhone(user),
        );
        return { count: categories.length, categories };
      },
    },
    {
      name: "get_earning_categories",
      description: "List earning categories. Returns { count, categories }.",
      inputSchema: PhoneNumberToolDTO,
      mutating: false,
      external: { topic: ToolTopic.Finance, risk: ToolRisk.Read },
      run: async (args, context) => {
        PhoneNumberToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
        const categories = await cashFlowService.getEarningCategories(
          requireCashFlowPhone(user),
        );
        return { count: categories.length, categories };
      },
    },
    {
      name: "get_bank_accounts",
      description: "List bank accounts referenced. Returns { count, banks }.",
      inputSchema: PhoneNumberToolDTO,
      mutating: false,
      external: { topic: ToolTopic.Finance, risk: ToolRisk.Read },
      run: async (args, context) => {
        PhoneNumberToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
        const banks = await cashFlowService.getBankAccount(
          requireCashFlowPhone(user),
        );
        return { count: banks.length, banks };
      },
    },
    {
      name: "get_bank_accounts_status",
      description:
        "List bank accounts with nonzero balances for a month. If date is omitted, uses the current date. Returns { count, bankAccounts: [ { bankAccount, balance } ] }.",
      inputSchema: GetBankAccountsStatusToolDTO,
      mutating: false,
      external: { topic: ToolTopic.Finance, risk: ToolRisk.Read },
      run: async (args, context) => {
        const input = GetBankAccountsStatusToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
        const bankAccounts = await cashFlowService.getBankAccountsStatus(
          requireCashFlowPhone(user),
          parseToolDate(input.date),
        );
        return { count: bankAccounts.length, bankAccounts };
      },
    },
    {
      name: "sync_bank_account_balance",
      description: [
        "Reconcile a bank account's tracked balance with the real balance reported by the user. Automatically computes the difference and creates an earning (if money appeared, e.g. interest) or expense (if money disappeared) transaction to bring the spreadsheet in sync. Bank account, category, and description are automatically resolved via classification.",
        bankAccountBalancesNote,
        "Returns { message, bankAccountBalances }.",
      ].join("\n"),
      inputSchema: SyncBankAccountBalanceToolDTO,
      mutating: true,
      external: { topic: ToolTopic.Finance, risk: ToolRisk.Write },
      afterRound: loadBankAccountBalances,
      run: async (args, context) => {
        const input = SyncBankAccountBalanceToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
        await transactionEntries.syncBalance({
          idUser: user.id,
          phoneNumber: requireCashFlowPhone(user),
          userMessage: input.user_message,
          currentBalance: input.current_balance,
          date: parseToolDate(input.date) ?? new Date(),
          model: context.model,
        });
        return { message: "Bank account balance synced successfully" };
      },
    },
  ];
}

const bankAccountBalancesNote =
  "The result includes bankAccountBalances: the current balance of every account, read once after every record in the response finished. Records sent together in one response can run at the same time and are written in the order they were sent.";

function requireCashFlowPhone(user: User): string {
  if (!user.phoneNumber) {
    throw new ValidationException(
      "User phone number is required for cash-flow tools",
      "Share your phone number before using spreadsheet-backed financial tools.",
    );
  }
  return user.phoneNumber;
}

function serializeMonthlyExpense(item: MonthlyExpenseItemDTO) {
  return {
    id: item.expense.id,
    name: item.expense.name,
    expectedAmount: item.expense.expectedAmount,
    dueDay: item.expense.dueDay,
    category: item.expense.category,
    defaultBankAccount: item.expense.defaultBankAccount,
    month: item.month,
    isPaid: item.isPaid,
    paidAt: item.paidAt?.toISOString(),
  };
}
