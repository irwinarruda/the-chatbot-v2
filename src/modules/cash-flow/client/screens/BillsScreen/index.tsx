import { useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { ErrorAlert } from "~/client/shared/components/ErrorAlert";
import { AppShell } from "~/client/shared/components/terminal/AppShell";
import { TerminalPageHeader } from "~/client/shared/components/terminal/TerminalPageHeader";
import { Button } from "~/client/shared/components/ui/button";
import { Field, FieldLabel } from "~/client/shared/components/ui/field";
import { clientErrorMessage } from "~/client/shared/error/ApiError";
import { usePrefs } from "~/client/shared/hooks/usePrefs";
import { getDictionary } from "~/client/shared/i18n/dictionary";
import { useApp } from "~/client/shared/stores/app";
import { MonthlyExpenseErrorCode } from "~/modules/cash-flow/client/app/services/MonthlyExpenseService";
import {
  type BillsSearch,
  getCurrentBillsMonth,
  toBillsRouteSearch,
} from "~/modules/cash-flow/client/parsers/BillsSearch";
import type {
  MonthlyExpenseDTO,
  PayMonthlyExpenseRequestDTO,
} from "~/modules/cash-flow/contracts/http/monthly-expense";
import { BillsMonthSelect } from "./BillsMonthSelect";
import { MonthlyExpenseDialog } from "./MonthlyExpenseDialog";
import type { MonthlyExpenseFormValue } from "./MonthlyExpenseForm";
import { MonthlyExpenseList } from "./MonthlyExpenseList";
import { MonthlyExpensePaymentDialog } from "./MonthlyExpensePaymentDialog";
import { MonthlyExpenseProgress } from "./MonthlyExpenseProgress";

export function BillsScreen({ search }: { search: BillsSearch }) {
  const navigate = useNavigate();
  const prefs = usePrefs();
  const loadedExpenses = useApp((state) => state.monthlyExpenses);
  const month = useApp((state) => state.monthlyExpenseMonth);
  const isBootstrapping = useApp(
    (state) => state.isMonthlyExpenseBootstrapping,
  );
  const isStale = useApp((state) => state.isMonthlyExpenseStale);
  const isSubmitting = useApp((state) => state.isMonthlyExpenseSubmitting);
  const error = useApp((state) => state.monthlyExpenseError);
  const bootstrap = useApp((state) => state.bootstrapMonthlyExpenses);
  const createExpense = useApp((state) => state.createMonthlyExpense);
  const updateExpense = useApp((state) => state.updateMonthlyExpense);
  const archiveExpense = useApp((state) => state.archiveMonthlyExpense);
  const clearError = useApp((state) => state.clearMonthlyExpenseError);
  const payFromAccount = useApp((state) => state.payMonthlyExpenseFromAccount);
  const dashboard = useApp((state) => state.cashFlowDashboard);
  const loadAccounts = useApp((state) => state.bootstrapCashFlow);
  const isLoadingAccounts = useApp((state) => state.isCashFlowBootstrapping);
  const accountError = useApp((state) => state.cashFlowError);
  const [payingExpenseId, setPayingExpenseId] = useState<string>();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<MonthlyExpenseDTO>();
  const isDialogOpen = isCreateOpen || editingExpense !== undefined;
  const dictionary = getDictionary(prefs.locale);
  const t = dictionary.billsPage;
  const currentMonth = getCurrentBillsMonth();
  const selectedMonth = search.month ?? currentMonth;
  const isSelectedMonthLoaded = month === selectedMonth;
  const monthlyExpenses = isSelectedMonthLoaded ? loadedExpenses : [];
  const isLoading =
    !isSelectedMonthLoaded || (isBootstrapping && monthlyExpenses.length === 0);
  const isLocked = isSubmitting || isStale || !isSelectedMonthLoaded;
  const payingExpense = monthlyExpenses.find(
    (item) => item.id === payingExpenseId,
  );
  const errorMessages: Record<MonthlyExpenseErrorCode, string> = {
    loading: t.errorLoading,
    saving: t.errorSaving,
    deleting: t.errorDeleting,
  };
  const errorMessage = clientErrorMessage(error, errorMessages);

  function onOpenPayment(id: string) {
    clearError();
    setPayingExpenseId(id);
    void loadAccounts();
  }

  async function onPayFromAccount(dto: PayMonthlyExpenseRequestDTO) {
    if (!payingExpense) return;
    const paidExpense = await payFromAccount(payingExpense.id, dto);
    if (!paidExpense) return;
    setPayingExpenseId(undefined);
    await loadAccounts();
  }

  function onCloseDialog() {
    setIsCreateOpen(false);
    setEditingExpense(undefined);
  }

  function onOpenCreate() {
    setEditingExpense(undefined);
    setIsCreateOpen(true);
  }

  function onOpenEdit(expense: MonthlyExpenseDTO) {
    setIsCreateOpen(false);
    setEditingExpense(expense);
  }

  async function onSaveDialog(value: MonthlyExpenseFormValue) {
    if (editingExpense) {
      const expense = await updateExpense(editingExpense.id, {
        name: value.name,
        expectedAmount: value.expectedAmount ?? null,
        dueDay: value.dueDay ?? null,
        category: value.category ?? null,
        defaultBankAccount: value.defaultBankAccount ?? null,
      });
      if (!expense) return;
      onCloseDialog();
      return;
    }
    const expense = await createExpense(value);
    if (!expense) return;
    onCloseDialog();
  }

  async function onDelete() {
    if (!editingExpense) return;
    const isArchived = await archiveExpense(editingExpense.id);
    if (isArchived) onCloseDialog();
  }

  function onMonthSelect(nextMonth: string) {
    if (!nextMonth) return;
    onCloseDialog();
    setPayingExpenseId(undefined);
    void navigate({
      to: "/bills",
      search: toBillsRouteSearch(nextMonth),
    });
  }

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  useEffect(() => {
    void bootstrap(selectedMonth);
  }, [bootstrap, selectedMonth]);

  useEffect(() => {
    if (search.month) return;
    function refreshAfterMonthChange() {
      const nextCurrentMonth = getCurrentBillsMonth();
      if (month && nextCurrentMonth !== month) void bootstrap(nextCurrentMonth);
    }
    const interval = window.setInterval(refreshAfterMonthChange, 60_000);
    document.addEventListener("visibilitychange", refreshAfterMonthChange);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshAfterMonthChange);
    };
  }, [bootstrap, month, search.month]);

  return (
    <AppShell
      activePath="/bills"
      dictionary={dictionary}
      showLogout
      title={t.windowTitle}
    >
      <TerminalPageHeader
        primaryAction={{
          icon: Plus,
          label: t.createPrompt,
          onClick: onOpenCreate,
        }}
        heading={t.heading}
        subtitle={t.subtitle}
      />
      <ErrorAlert
        className="mb-4"
        message={errorMessage}
        onDismiss={clearError}
      />
      <section aria-label={t.monthNavigationLabel} className="mb-4">
        <div className="flex flex-wrap items-center gap-2">
          <Field className="w-full min-w-0 gap-1.5 sm:w-auto sm:min-w-72">
            <FieldLabel className="sr-only" htmlFor="bills-month">
              {t.monthLabel}
            </FieldLabel>
            <BillsMonthSelect
              describedBy="bills-month-description"
              id="bills-month"
              locale={prefs.locale}
              maxMonth={currentMonth}
              nextMonthLabel={t.nextMonth}
              onMonthChange={onMonthSelect}
              previousMonthLabel={t.previousMonth}
              value={selectedMonth}
            />
          </Field>
          {search.month !== undefined && (
            <Button
              onClick={() => onMonthSelect(currentMonth)}
              type="button"
              variant="ghost"
            >
              {t.currentMonthAction}
            </Button>
          )}
        </div>
        <p
          className="mt-2 mb-0 text-muted-foreground text-xs"
          id="bills-month-description"
        >
          {t.monthHistoryHint}
        </p>
      </section>
      <MonthlyExpenseProgress
        expenses={monthlyExpenses}
        hiddenMonetaryValueLabel={dictionary.common.hiddenMonetaryValue}
        locale={prefs.locale}
        t={t}
      />
      <section aria-labelledby="monthly-bills-list" className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2
            className="m-0 font-medium text-foreground text-sm"
            id="monthly-bills-list"
          >
            {t.listLabel}
          </h2>
          <p className="m-0 text-muted-foreground text-xs">{t.listHint}</p>
        </div>
        <MonthlyExpenseList
          expenses={monthlyExpenses}
          isLoading={isLoading}
          isLocked={isLocked}
          onCreate={onOpenCreate}
          onEdit={onOpenEdit}
          onPayFromAccount={onOpenPayment}
        />
      </section>
      {payingExpense && (
        <MonthlyExpensePaymentDialog
          bankAccounts={dashboard.bankAccounts}
          categories={dashboard.expenseCategories}
          expense={payingExpense}
          hiddenMonetaryValueLabel={dictionary.common.hiddenMonetaryValue}
          isLoading={isLoadingAccounts}
          isSubmitting={isSubmitting}
          key={`${payingExpense.id}:${payingExpense.month}`}
          loadError={accountError !== undefined}
          locale={prefs.locale}
          onClose={() => setPayingExpenseId(undefined)}
          onSave={(dto) => void onPayFromAccount(dto)}
          paymentError={error === MonthlyExpenseErrorCode.Saving}
          t={t}
        />
      )}
      <MonthlyExpenseDialog
        bankAccounts={dashboard.bankAccounts}
        canArchive={selectedMonth === currentMonth}
        categories={dashboard.expenseCategories}
        expense={editingExpense}
        isSubmitting={isSubmitting}
        onClose={onCloseDialog}
        onDelete={onDelete}
        onSave={onSaveDialog}
        open={isDialogOpen}
        t={t}
      />
    </AppShell>
  );
}
