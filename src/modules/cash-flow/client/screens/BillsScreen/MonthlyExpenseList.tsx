import { Plus, ReceiptText } from "lucide-react";
import { ListEmptyState } from "~/client/shared/components/ListEmptyState";
import { Button } from "~/client/shared/components/ui/button";
import { Skeleton } from "~/client/shared/components/ui/skeleton";
import { useDictionary } from "~/client/shared/hooks/useDictionary";
import { usePrefs } from "~/client/shared/hooks/usePrefs";
import { useApp } from "~/client/shared/stores/app";
import { compareBillsByUrgency } from "~/modules/cash-flow/client/parsers/BillsSearch";
import type { MonthlyExpenseDTO } from "~/modules/cash-flow/contracts/http/monthly-expense";
import { MonthlyExpenseRow } from "./MonthlyExpenseRow";

export function MonthlyExpenseList({
  expenses,
  isLoading,
  isLocked,
  onCreate,
  onEdit,
  onPayFromAccount,
}: {
  expenses: MonthlyExpenseDTO[];
  isLoading: boolean;
  isLocked: boolean;
  onCreate: () => void;
  onEdit: (expense: MonthlyExpenseDTO) => void;
  onPayFromAccount: (id: string) => void;
}) {
  const prefs = usePrefs();
  const { billsPage: t, common } = useDictionary();
  const transactions = useApp((state) => state.cashFlowDashboard.transactions);
  const setPaid = useApp((state) => state.setMonthlyExpensePaid);

  if (isLoading) return <MonthlyExpenseListSkeleton label={t.loading} />;
  if (expenses.length === 0) {
    return (
      <ListEmptyState
        actions={
          <Button onClick={onCreate} type="button">
            <Plus />
            {t.createPrompt}
          </Button>
        }
        description={t.emptyHint}
        icon={ReceiptText}
        title={t.emptyState}
      />
    );
  }

  return (
    <ul className="m-0 list-none divide-y divide-border overflow-hidden rounded-xl border border-border bg-card p-0">
      {[...expenses].sort(compareBillsByUrgency).map((expense) => (
        <li key={expense.id}>
          <MonthlyExpenseRow
            bankAccount={
              transactions.find(
                (transaction) =>
                  transaction.paymentId === `${expense.id}:${expense.month}`,
              )?.bankAccount
            }
            expense={expense}
            hiddenMonetaryValueLabel={common.hiddenMonetaryValue}
            isSubmitting={isLocked}
            locale={prefs.locale}
            onEdit={() => onEdit(expense)}
            onPayFromAccount={() => onPayFromAccount(expense.id)}
            onTogglePaid={() => void setPaid(expense.id, !expense.isPaid)}
            t={t}
          />
        </li>
      ))}
    </ul>
  );
}

function MonthlyExpenseListSkeleton({ label }: { label: string }) {
  return (
    <div
      aria-label={label}
      className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card"
      role="status"
    >
      <span className="sr-only">{label}</span>
      {[0, 1, 2].map((item) => (
        <div
          aria-hidden="true"
          className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3"
          key={item}
        >
          <Skeleton className="size-5 rounded-sm" />
          <div className="space-y-1">
            <Skeleton className="h-3.5 w-2/3" />
            <Skeleton className="h-3 w-1/2" />
          </div>
          <Skeleton className="pointer-fine:h-7 h-11 w-16" />
        </div>
      ))}
    </div>
  );
}
