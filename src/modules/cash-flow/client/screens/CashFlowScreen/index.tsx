import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowRightLeft,
  FileSpreadsheet,
  Landmark,
  Plus,
  RefreshCw,
} from "lucide-react";
import { useEffect, useState } from "react";
import { ErrorAlert } from "~/client/shared/components/ErrorAlert";
import { MonetaryValue } from "~/client/shared/components/MonetaryValue";
import { AppShell } from "~/client/shared/components/terminal/AppShell";
import { TerminalPageHeader } from "~/client/shared/components/terminal/TerminalPageHeader";
import { cn } from "~/client/shared/components/ui/lib/utils";
import { clientErrorMessage } from "~/client/shared/error/ApiError";
import { usePrefs } from "~/client/shared/hooks/usePrefs";
import { getDictionary, getIntlLocale } from "~/client/shared/i18n/dictionary";
import { useApp } from "~/client/shared/stores/app";
import type { CashFlowErrorCode } from "~/modules/cash-flow/client/app/services/CashFlowService";
import { getCurrentBillsMonth } from "~/modules/cash-flow/client/parsers/BillsSearch";
import {
  calculateCashFlowNetBalance,
  summarizeCashFlowMonth,
} from "~/modules/cash-flow/client/parsers/CashFlowBalances";
import {
  type CashFlowFilterValues,
  type CashFlowSearch,
  toCashFlowRouteSearch,
} from "~/modules/cash-flow/client/parsers/CashFlowSearch";
import type {
  CashFlowTransactionResponseDTO,
  CreateCashFlowTransactionRequestDTO,
  SyncCashFlowBankAccountRequestDTO,
} from "~/modules/cash-flow/contracts/http/cash-flow";
import type { SaveCashFlowTransferRequestDTO } from "~/modules/cash-flow/contracts/http/cash-flow-transfer";
import { formatCashFlowDate } from "~/modules/cash-flow/domain/cash-flow-date";
import { calendarDate } from "~/shared/domain/calendar-date";
import { CashFlowFilters } from "./CashFlowFilters";
import { CashFlowStatement } from "./CashFlowStatement";
import { CashFlowSyncDialog } from "./CashFlowSyncDialog";
import { CashFlowTransactionDialog } from "./CashFlowTransactionDialog";
import { CashFlowTransferDialog } from "./CashFlowTransferDialog";

export function CashFlowScreen({ search }: { search: CashFlowSearch }) {
  const navigate = useNavigate();
  const prefs = usePrefs();
  const dashboard = useApp((state) => state.cashFlowDashboard);
  const isBootstrapping = useApp((state) => state.isCashFlowBootstrapping);
  const isSubmitting = useApp((state) => state.isCashFlowSubmitting);
  const error = useApp((state) => state.cashFlowError);
  const bootstrap = useApp((state) => state.bootstrapCashFlow);
  const createTransaction = useApp((state) => state.createCashFlowTransaction);
  const syncBankAccount = useApp((state) => state.syncCashFlowBankAccount);
  const updateTransaction = useApp((state) => state.updateCashFlowTransaction);
  const clearError = useApp((state) => state.clearCashFlowError);
  const saveTransfer = useApp((state) => state.saveCashFlowTransfer);
  const [transferDraft, setTransferDraft] =
    useState<SaveCashFlowTransferRequestDTO>();
  const [editingTransferId, setEditingTransferId] = useState<string>();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] =
    useState<CashFlowTransactionResponseDTO>();
  const [isSyncOpen, setIsSyncOpen] = useState(false);
  const dictionary = getDictionary(prefs.locale);
  const t = dictionary.cashFlowPage;
  const filters: CashFlowFilterValues = {
    q: search.q ?? "",
    type: search.type ?? "all",
    bankAccount: search.bankAccount ?? "",
    category: search.category ?? "",
    from: search.from ?? "",
    to: search.to ?? "",
  };
  const categories = [
    ...new Set([
      ...dashboard.expenseCategories,
      ...dashboard.earningCategories,
    ]),
  ].sort((first, second) => first.localeCompare(second));
  const currency = new Intl.NumberFormat(getIntlLocale(prefs.locale), {
    style: "currency",
    currency: "BRL",
  });
  const errorMessages: Record<CashFlowErrorCode, string> = {
    loading: t.errorLoading,
    refreshing: t.errorRefreshing,
    saving: t.errorSaving,
    updating: t.errorUpdating,
    syncing: t.errorSyncing,
    deleting: t.errorDeleting,
    connecting: t.errorConnecting,
  };
  const errorMessage = clientErrorMessage(error, errorMessages);

  function onOpenTransfer(id?: string) {
    clearError();
    setEditingTransferId(id);
    const entries = dashboard.transactions.filter(
      (item) => id && item.transferId === id,
    );
    const debit = entries.find((item) => item.value < 0);
    const credit = entries.find((item) => item.value > 0);
    setTransferDraft({
      id: id ?? crypto.randomUUID(),
      from: debit?.bankAccount ?? dashboard.bankAccounts[0] ?? "",
      to: credit?.bankAccount ?? "",
      value: Math.abs(debit?.value ?? 0),
      date: debit?.date ?? formatCashFlowDate(new Date()),
      description: debit?.description ?? "",
    });
  }

  async function onSaveTransfer(value: SaveCashFlowTransferRequestDTO) {
    if (await saveTransfer(value, editingTransferId !== undefined))
      setTransferDraft(undefined);
  }

  function onChangeFilters(patch: Partial<CashFlowFilterValues>) {
    void navigate({
      to: "/cash-flow",
      search: toCashFlowRouteSearch({ ...filters, ...patch }),
      replace: true,
    });
  }

  function onClearFilters() {
    void navigate({ to: "/cash-flow", search: {}, replace: true });
  }

  function onOpenTransaction(transaction?: CashFlowTransactionResponseDTO) {
    clearError();
    setEditingTransaction(transaction);
    setIsCreateOpen(true);
  }

  function onCloseTransaction() {
    setIsCreateOpen(false);
  }

  async function onSaveTransaction(value: CreateCashFlowTransactionRequestDTO) {
    let isSaved = false;
    if (editingTransaction) {
      isSaved = await updateTransaction(editingTransaction, value);
    } else {
      isSaved = await createTransaction(value);
    }
    if (isSaved) onCloseTransaction();
  }

  async function onSync(value: SyncCashFlowBankAccountRequestDTO) {
    const isSynced = await syncBankAccount(value);
    if (isSynced) setIsSyncOpen(false);
  }

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const netBalance = calculateCashFlowNetBalance(dashboard.bankAccountStatuses);
  const currentMonth = getCurrentBillsMonth();
  const monthSummary = summarizeCashFlowMonth(
    dashboard.transactions,
    currentMonth,
  );
  const monthLabel = calendarDate(`${currentMonth}-15`).toLocaleDateString(
    prefs.locale,
    { month: "long", timeZone: "America/Sao_Paulo" },
  );

  return (
    <AppShell
      activePath="/cash-flow"
      dictionary={dictionary}
      showLogout
      title={t.windowTitle}
    >
      <TerminalPageHeader
        primaryAction={{
          icon: Plus,
          isDisabled: isBootstrapping || dashboard.bankAccounts.length === 0,
          label: t.newTransaction,
          onClick: () => onOpenTransaction(),
        }}
        secondaryActions={[
          {
            icon: ArrowRightLeft,
            isDisabled: isBootstrapping || isSubmitting,
            label: t.transferAction,
            onClick: () => onOpenTransfer(),
            shortLabel: t.transferShort,
          },
          {
            icon: RefreshCw,
            isDisabled: isBootstrapping || dashboard.bankAccounts.length === 0,
            label: t.syncAction,
            onClick: () => setIsSyncOpen(true),
            shortLabel: t.syncShort,
          },
          {
            icon: FileSpreadsheet,
            label: t.connectAction,
            link: <Link to="/cash-flow/connect" />,
          },
        ]}
        heading={t.heading}
        subtitle={t.subtitle}
      />
      <ErrorAlert
        className="mb-4"
        message={errorMessage}
        onDismiss={clearError}
      />
      {dashboard.bankAccountStatuses.length > 0 && (
        <section
          aria-labelledby="cash-flow-balances"
          className="mb-6 rounded-xl border border-border bg-card"
        >
          <div className="px-5 pt-4 pb-4">
            <h2
              className="m-0 font-medium text-muted-foreground text-sm"
              id="cash-flow-balances"
            >
              {t.netBalanceLabel}
            </h2>
            <p
              className={cn(
                "m-0 mt-1 font-semibold text-3xl tabular-nums tracking-tight",
                netBalance < 0 ? "text-destructive" : "text-foreground",
              )}
            >
              <MonetaryValue
                hiddenLabel={dictionary.common.hiddenMonetaryValue}
              >
                {currency.format(netBalance)}
              </MonetaryValue>
            </p>
          </div>
          <dl className="m-0 grid grid-cols-3 gap-2 border-border border-t px-5 py-3 sm:gap-3">
            <div className="min-w-0">
              <dt className="truncate text-muted-foreground text-xs">
                {t.monthIncome}
                <span className="hidden sm:inline"> · {monthLabel}</span>
              </dt>
              <dd className="m-0 font-medium text-sm text-success tabular-nums">
                <MonetaryValue
                  hiddenLabel={dictionary.common.hiddenMonetaryValue}
                >
                  {currency.format(monthSummary.income)}
                </MonetaryValue>
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="truncate text-muted-foreground text-xs">
                {t.monthSpending}
              </dt>
              <dd className="m-0 font-medium text-foreground text-sm tabular-nums">
                <MonetaryValue
                  hiddenLabel={dictionary.common.hiddenMonetaryValue}
                >
                  {currency.format(monthSummary.spending)}
                </MonetaryValue>
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="truncate text-muted-foreground text-xs">
                {t.monthNet}
              </dt>
              <dd className="m-0 font-medium text-foreground text-sm tabular-nums">
                <MonetaryValue
                  hiddenLabel={dictionary.common.hiddenMonetaryValue}
                >
                  {currency.format(monthSummary.income - monthSummary.spending)}
                </MonetaryValue>
              </dd>
            </div>
          </dl>
          <ul
            aria-label={t.accountBalancesLabel}
            className="m-0 grid list-none grid-cols-1 divide-y divide-border border-border border-t p-0 sm:grid-cols-3 sm:gap-x-3 sm:gap-y-4 sm:divide-y-0 sm:px-5 sm:py-4"
          >
            {dashboard.bankAccountStatuses.map((account) => (
              <li
                className="flex min-w-0 items-baseline justify-between gap-3 px-5 py-3 sm:block sm:p-0"
                key={account.bankAccount}
              >
                <p
                  className="m-0 flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs"
                  title={account.bankAccount}
                >
                  <Landmark className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{account.bankAccount}</span>
                </p>
                <p
                  className={cn(
                    "m-0 shrink-0 font-medium text-base tabular-nums sm:mt-1",
                    account.balance < 0
                      ? "text-destructive"
                      : "text-foreground",
                  )}
                >
                  <MonetaryValue
                    hiddenLabel={dictionary.common.hiddenMonetaryValue}
                  >
                    {currency.format(account.balance)}
                  </MonetaryValue>
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="mb-4">
        <CashFlowFilters
          bankAccounts={dashboard.bankAccounts}
          categories={categories}
          filters={filters}
          onChange={onChangeFilters}
          onClear={onClearFilters}
          t={t}
        />
      </div>
      <CashFlowStatement
        currency={currency}
        filters={filters}
        onClearFilters={onClearFilters}
        onEdit={onOpenTransaction}
        onEditTransfer={onOpenTransfer}
      />
      {transferDraft && (
        <CashFlowTransferDialog
          bankAccounts={dashboard.bankAccounts}
          error={errorMessage}
          initialValue={transferDraft}
          isEditing={editingTransferId !== undefined}
          isSubmitting={isSubmitting}
          key={transferDraft.id}
          onClose={() => setTransferDraft(undefined)}
          onSave={(value) => void onSaveTransfer(value)}
          t={t}
        />
      )}
      <CashFlowTransactionDialog
        bankAccounts={dashboard.bankAccounts}
        earningCategories={dashboard.earningCategories}
        error={errorMessage}
        expenseCategories={dashboard.expenseCategories}
        isSubmitting={isSubmitting}
        onClose={onCloseTransaction}
        onSave={(value) => void onSaveTransaction(value)}
        open={isCreateOpen}
        t={t}
        transaction={editingTransaction}
      />
      <CashFlowSyncDialog
        balances={Object.fromEntries(
          dashboard.bankAccountStatuses.map((account) => [
            account.bankAccount,
            account.balance,
          ]),
        )}
        bankAccounts={dashboard.bankAccounts}
        currency={currency}
        hiddenMonetaryValueLabel={dictionary.common.hiddenMonetaryValue}
        categories={categories}
        isSubmitting={isSubmitting}
        onClose={() => setIsSyncOpen(false)}
        onSave={(value) => void onSync(value)}
        open={isSyncOpen}
        t={t}
      />
    </AppShell>
  );
}
