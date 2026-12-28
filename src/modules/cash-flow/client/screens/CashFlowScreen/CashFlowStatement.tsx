import { SearchX, WalletCards, X } from "lucide-react";
import { ListEmptyState } from "~/client/shared/components/ListEmptyState";
import { Button } from "~/client/shared/components/ui/button";
import { Skeleton } from "~/client/shared/components/ui/skeleton";
import { useDictionary } from "~/client/shared/hooks/useDictionary";
import { usePrefs } from "~/client/shared/hooks/usePrefs";
import { useApp } from "~/client/shared/stores/app";
import {
  type CashFlowFilterValues,
  filterCashFlowTransactions,
} from "~/modules/cash-flow/client/parsers/CashFlowSearch";
import type { CashFlowTransactionResponseDTO } from "~/modules/cash-flow/contracts/http/cash-flow";
import { CashFlowTransactionList } from "./CashFlowTransactionList";

const loadingRows = ["first", "second", "third", "fourth"];

export function CashFlowStatement({
  currency,
  filters,
  onClearFilters,
  onEdit,
  onEditTransfer,
}: {
  currency: Intl.NumberFormat;
  filters: CashFlowFilterValues;
  onClearFilters: () => void;
  onEdit: (transaction: CashFlowTransactionResponseDTO) => void;
  onEditTransfer: (id: string) => void;
}) {
  const prefs = usePrefs();
  const { cashFlowPage: t, common } = useDictionary();
  const transactions = useApp((state) => state.cashFlowDashboard.transactions);
  const isBootstrapping = useApp((state) => state.isCashFlowBootstrapping);
  const isLocked = useApp(
    (state) => state.isCashFlowSubmitting || state.isCashFlowStale,
  );
  const deleteTransaction = useApp((state) => state.deleteCashFlowTransaction);
  const deleteTransfer = useApp((state) => state.deleteCashFlowTransfer);
  const isLoading = isBootstrapping && transactions.length === 0;
  const filteredTransactions = filterCashFlowTransactions(
    transactions,
    filters,
  );
  const hasTransactions = filteredTransactions.length > 0;
  const hasFilters = Object.values(filters).some(
    (value) => value && value !== "all",
  );

  return (
    <section aria-labelledby="cash-flow-list" className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <h2
          className="m-0 font-medium text-foreground text-sm"
          id="cash-flow-list"
        >
          {t.listLabel}
        </h2>
        <span className="text-muted-foreground text-xs tabular-nums">
          {filteredTransactions.length} {t.results}
        </span>
      </div>
      {isLoading && (
        <div aria-busy="true" aria-live="polite" className="space-y-2">
          <span className="sr-only">{t.loading}</span>
          {loadingRows.map((row) => (
            <Skeleton
              className="h-16 w-full rounded-lg border border-border bg-muted/50"
              key={row}
            />
          ))}
        </div>
      )}
      {hasTransactions && (
        <CashFlowTransactionList
          currency={currency}
          hiddenMonetaryValueLabel={common.hiddenMonetaryValue}
          isSubmitting={isLocked}
          key={JSON.stringify(filters)}
          locale={prefs.locale}
          onDelete={(transaction) => void deleteTransaction(transaction)}
          onDeleteTransfer={(id) => void deleteTransfer(id)}
          onEdit={onEdit}
          onEditTransfer={onEditTransfer}
          t={t}
          transactions={filteredTransactions}
        />
      )}
      {!isLoading && !hasTransactions && (
        <ListEmptyState
          actions={
            hasFilters && (
              <Button onClick={onClearFilters} type="button" variant="outline">
                <X />
                {t.clearFilters}
              </Button>
            )
          }
          description={hasFilters ? t.noResultsHint : t.emptyHint}
          icon={hasFilters ? SearchX : WalletCards}
          title={hasFilters ? t.noResults : t.emptyState}
        />
      )}
    </section>
  );
}
