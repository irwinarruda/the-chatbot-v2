import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { getDictionary } from "~/client/shared/i18n/dictionary";
import { useApp } from "~/client/shared/stores/app";
import { BillsScreen } from "~/modules/cash-flow/client/screens/BillsScreen";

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

  describe("when the month turns while the page is open", () => {
    const loadMonth = vi.fn(async (month?: string) => {
      useApp.setState({ monthlyExpenseMonth: month, monthlyExpenses: [] });
    });

    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-06-30T23:59:30-03:00"));
      loadMonth.mockClear();
      useApp.setState({ bootstrapMonthlyExpenses: loadMonth });
    });

    afterEach(() => vi.useRealTimers());

    function expectMonth(month: string) {
      expect(loadMonth).toHaveBeenLastCalledWith(month);
      expect(
        screen.queryByRole("status", { name: t.loading }),
      ).not.toBeInTheDocument();
    }

    test("moves to the new month instead of loading forever", async () => {
      render(<BillsScreen search={{}} />);
      expectMonth("2026-06");

      await act(() => vi.advanceTimersByTimeAsync(60_000));
      expectMonth("2026-07");
      expect(loadMonth).toHaveBeenCalledTimes(2);
    });

    test("moves as soon as a sleeping tab is looked at again", async () => {
      render(<BillsScreen search={{}} />);
      vi.setSystemTime(new Date(2026, 6, 3, 9));
      await act(async () => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expectMonth("2026-07");
    });

    test.each([
      ["payment", t.payFromAccount],
      ["edit", t.editAction],
    ])(
      "closes an open %s dialog, because the same bill is another one next month",
      async (_dialog, action) => {
        const [rent] = useApp.getState().monthlyExpenses;
        loadMonth.mockImplementation(async (month = "") => {
          useApp.setState({
            monthlyExpenseMonth: month,
            monthlyExpenses: [{ ...rent, month }],
          });
        });
        render(<BillsScreen search={{}} />);
        fireEvent.click(screen.getByRole("button", { name: action }));
        expect(screen.getByRole("dialog")).toBeInTheDocument();

        await act(() => vi.advanceTimersByTimeAsync(60_000));
        expectMonth("2026-07");
        expect(screen.getByText("Rent")).toBeInTheDocument();
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      },
    );

    test("stays on the month the address names", async () => {
      render(<BillsScreen search={{ month: "2026-05" }} />);
      await act(() => vi.advanceTimersByTimeAsync(60_000));
      expectMonth("2026-05");
      expect(loadMonth).toHaveBeenCalledTimes(1);
    });
  });
});
