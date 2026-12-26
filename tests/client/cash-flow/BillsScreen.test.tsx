import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { BillsScreen } from "~/client/modules/cash-flow/screens/BillsScreen";
import { getDictionary } from "~/client/shared/i18n/dictionary";
import { useApp } from "~/client/shared/stores/app";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
}));

vi.mock("~/client/shared/hooks/usePrefs", () => ({
  usePrefs: () => ({ locale: "en", theme: "dark", palette: "barro" }),
}));

vi.mock("~/client/shared/components/terminal/AppShell", () => ({
  AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

const t = getDictionary("en").billsPage;
const initialState = useApp.getState();

beforeEach(() => {
  useApp.setState({
    ...initialState,
    bootstrapCashFlow: vi.fn(async () => {}),
    bootstrapMonthlyExpenses: vi.fn(async () => {}),
    monthlyExpenseMonth: "2026-06",
    monthlyExpenses: [
      {
        id: "rent",
        name: "Rent",
        expectedAmount: 1800,
        month: "2026-06",
        isPaid: false,
        createdAt: "2026-06-01T12:00:00.000Z",
        updatedAt: "2026-06-01T12:00:00.000Z",
      },
    ],
  });
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
});

afterEach(() => {
  useApp.setState(initialState, true);
});

describe("BillsScreen", () => {
  test("never shows the bills or totals of the month it still holds under another month", () => {
    const { container } = render(<BillsScreen search={{ month: "2026-05" }} />);
    expect(screen.queryByText("Rent")).not.toBeInTheDocument();
    expect(container).not.toHaveTextContent("1,800");
    expect(screen.getByRole("status", { name: t.loading })).toBeInTheDocument();
  });

  test("shows the held month at once but waits for fresh data before it can be changed", () => {
    useApp.setState({ isMonthlyExpenseStale: true });
    render(<BillsScreen search={{ month: "2026-06" }} />);
    expect(screen.getByText("Rent")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t.editAction })).toBeDisabled();
  });
});
