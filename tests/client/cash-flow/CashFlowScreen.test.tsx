import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { getDictionary } from "~/client/shared/i18n/dictionary";
import { useApp } from "~/client/shared/stores/app";
import { CashFlowScreen } from "~/modules/cash-flow/client/screens/CashFlowScreen";
import type { CashFlowTransactionResponseDTO } from "~/modules/cash-flow/contracts/http/cash-flow";
import { CashFlowTransactionType } from "~/modules/cash-flow/domain/cash-flow-transaction-type";

vi.mock("@tanstack/react-router", () => ({
  Link: (props: { children?: ReactNode }) => <a href="/">{props.children}</a>,
  useNavigate: () => vi.fn(),
}));

vi.mock("~/client/shared/hooks/usePrefs", () => ({
  usePrefs: () => ({ locale: "en", theme: "dark", palette: "barro" }),
}));

vi.mock("~/client/shared/components/terminal/AppShell", () => ({
  AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

const t = getDictionary("en").cashFlowPage;
const initialState = useApp.getState();

function createTransactions(count: number): CashFlowTransactionResponseDTO[] {
  return Array.from({ length: count }, (_, position) => ({
    position,
    date: "2026-07-02",
    value: -25,
    type: CashFlowTransactionType.Expense,
    category: "Food",
    description: `Transaction ${position}`,
    bankAccount: "NuConta",
  }));
}

beforeEach(() => {
  useApp.setState(initialState, true);
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: true,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
});

afterEach(() => {
  useApp.setState(initialState, true);
});

describe("CashFlowScreen", () => {
  test("keeps the loaded rows when a transaction far down the list is deleted", async () => {
    let onIntersection: IntersectionObserverCallback = () => {};
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: IntersectionObserverCallback) {
          onIntersection = callback;
        }

        observe() {}

        disconnect() {}
      },
    );
    const deleteTransaction = vi.fn(
      async (transaction: CashFlowTransactionResponseDTO) => {
        useApp.setState((state) => ({
          cashFlowDashboard: {
            ...state.cashFlowDashboard,
            transactions: state.cashFlowDashboard.transactions.filter(
              (item) => item.position !== transaction.position,
            ),
          },
        }));
        return true;
      },
    );
    useApp.setState({
      bootstrapCashFlow: async () => {},
      deleteCashFlowTransaction: deleteTransaction,
      cashFlowDashboard: {
        transactions: createTransactions(45),
        bankAccounts: ["NuConta"],
        expenseCategories: ["Food"],
        earningCategories: [],
        bankAccountStatuses: [],
      },
    });
    const user = userEvent.setup();
    render(<CashFlowScreen search={{}} />);
    act(() => {
      onIntersection(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    });
    expect(screen.getAllByRole("article")).toHaveLength(40);

    const row = screen
      .getByRole("heading", { name: "Transaction 10" })
      .closest("article");
    if (!row) throw new Error("The row was not rendered");
    await user.click(
      within(row).getByRole("button", { name: t.deleteTransactionAction }),
    );
    await user.click(screen.getByRole("button", { name: t.deleteAction }));

    expect(deleteTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ position: 10, description: "Transaction 10" }),
    );
    expect(
      screen.queryByRole("heading", { name: "Transaction 10" }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(40);
  });

  function seedEditableDashboard(transaction: CashFlowTransactionResponseDTO) {
    const updateTransaction = vi.fn(async () => true);
    useApp.setState({
      bootstrapCashFlow: async () => {},
      updateCashFlowTransaction: updateTransaction,
      cashFlowDashboard: {
        transactions: [transaction],
        bankAccounts: ["NuConta", "Caju"],
        expenseCategories: ["Food", "Market"],
        earningCategories: ["Salary", "Refund"],
        bankAccountStatuses: [],
      },
    });
    return updateTransaction;
  }

  const lunch: CashFlowTransactionResponseDTO = {
    position: 0,
    date: "2026-07-02",
    value: -25,
    type: CashFlowTransactionType.Expense,
    category: "Food",
    description: "Lunch",
    bankAccount: "NuConta",
  };

  test("edits every field of a transaction from its row", async () => {
    const updateTransaction = seedEditableDashboard(lunch);
    const user = userEvent.setup();
    render(<CashFlowScreen search={{}} />);

    await user.click(
      screen.getByRole("button", { name: t.editTransactionAction }),
    );
    const dialog = screen.getByRole("dialog", {
      name: t.editTransactionAction,
    });
    expect(within(dialog).getByLabelText(t.amountLabel)).toHaveValue(25);
    expect(within(dialog).getByLabelText(t.descriptionLabel)).toHaveValue(
      "Lunch",
    );
    await user.click(within(dialog).getByRole("button", { name: t.earning }));
    const amount = within(dialog).getByLabelText(t.amountLabel);
    await user.clear(amount);
    await user.type(amount, "30.5");
    const date = within(dialog).getByLabelText(t.dateLabel);
    await user.clear(date);
    await user.type(date, "2026-07-05");
    const description = within(dialog).getByLabelText(t.descriptionLabel);
    await user.clear(description);
    await user.type(description, "Lunch refund");
    await user.selectOptions(
      within(dialog).getByLabelText(t.bankAccountLabel),
      "Caju",
    );
    await user.selectOptions(
      within(dialog).getByLabelText(t.categoryLabel),
      "Refund",
    );
    await user.click(
      screen.getByRole("button", { name: t.saveTransactionAction }),
    );

    expect(updateTransaction).toHaveBeenCalledWith(lunch, {
      type: CashFlowTransactionType.Earning,
      date: "2026-07-05",
      value: 30.5,
      category: "Refund",
      description: "Lunch refund",
      bankAccount: "Caju",
    });
    expect(
      screen.queryByRole("dialog", { name: t.editTransactionAction }),
    ).not.toBeInTheDocument();
  });

  test("keeps a category and account the spreadsheet lists no longer", async () => {
    const legacy = {
      ...lunch,
      category: "Old groceries",
      bankAccount: "Closed account",
    };
    const updateTransaction = seedEditableDashboard(legacy);
    const user = userEvent.setup();
    render(<CashFlowScreen search={{}} />);

    await user.click(
      screen.getByRole("button", { name: t.editTransactionAction }),
    );
    await user.click(
      screen.getByRole("button", { name: t.saveTransactionAction }),
    );

    expect(updateTransaction).toHaveBeenCalledWith(
      legacy,
      expect.objectContaining({
        category: "Old groceries",
        bankAccount: "Closed account",
        value: 25,
      }),
    );
  });

  test("keeps a bill payment an expense while editing it", async () => {
    seedEditableDashboard({ ...lunch, paymentId: "bill-id:2026-07" });
    const user = userEvent.setup();
    render(<CashFlowScreen search={{}} />);

    await user.click(
      screen.getByRole("button", { name: t.editTransactionAction }),
    );

    expect(screen.getByRole("button", { name: t.earning })).toBeDisabled();
  });

  test("shows a failed edit inside the open dialog", async () => {
    const updateTransaction = seedEditableDashboard(lunch);
    updateTransaction.mockImplementation(async () => {
      useApp.setState({ cashFlowError: "updating" });
      return false;
    });
    const user = userEvent.setup();
    render(<CashFlowScreen search={{}} />);

    await user.click(
      screen.getByRole("button", { name: t.editTransactionAction }),
    );
    await user.click(
      screen.getByRole("button", { name: t.saveTransactionAction }),
    );

    const dialog = screen.getByRole("dialog", {
      name: t.editTransactionAction,
    });
    expect(within(dialog).getByText(t.errorUpdating)).toBeInTheDocument();
  });

  test("shows the kept rows at once but waits for fresh data before they can be changed", () => {
    useApp.setState({
      bootstrapCashFlow: async () => {},
      isCashFlowBootstrapping: true,
      isCashFlowStale: true,
      cashFlowDashboard: {
        transactions: createTransactions(1),
        bankAccounts: ["NuConta"],
        expenseCategories: ["Food"],
        earningCategories: [],
        bankAccountStatuses: [],
      },
    });
    render(<CashFlowScreen search={{}} />);
    const row = within(screen.getByRole("article"));
    const deleteButton = row.getByRole("button", {
      name: t.deleteTransactionAction,
    });
    expect(deleteButton).toBeDisabled();
    act(() =>
      useApp.setState({
        isCashFlowBootstrapping: false,
        isCashFlowStale: false,
      }),
    );
    expect(deleteButton).toBeEnabled();
  });
});
