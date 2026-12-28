import { useId } from "react";
import { TerminalResponsiveOverlay } from "~/client/shared/components/terminal/TerminalResponsiveOverlay";
import { Alert, AlertDescription } from "~/client/shared/components/ui/alert";
import { Button } from "~/client/shared/components/ui/button";
import type { Dictionary } from "~/client/shared/i18n/dictionary";
import type {
  CashFlowTransactionResponseDTO,
  CreateCashFlowTransactionRequestDTO,
} from "~/modules/cash-flow/contracts/http/cash-flow";
import { CashFlowTransactionForm } from "./CashFlowTransactionForm";

export function CashFlowTransactionDialog({
  bankAccounts,
  earningCategories,
  error,
  expenseCategories,
  isSubmitting,
  onClose,
  onSave,
  open,
  t,
  transaction,
}: {
  bankAccounts: string[];
  earningCategories: string[];
  error?: string;
  expenseCategories: string[];
  isSubmitting: boolean;
  onClose: () => void;
  onSave: (value: CreateCashFlowTransactionRequestDTO) => void;
  open: boolean;
  t: Dictionary["cashFlowPage"];
  transaction?: CashFlowTransactionResponseDTO;
}) {
  const formId = useId();
  const isEditing = transaction !== undefined;

  return (
    <TerminalResponsiveOverlay
      closeLabel={t.closeAction}
      description={isEditing ? t.editTransactionHint : t.newTransactionHint}
      footer={
        <div className="grid w-full grid-cols-2 gap-2 sm:ml-auto sm:flex sm:w-auto">
          <Button onClick={onClose} type="button" variant="outline">
            {t.cancelAction}
          </Button>
          <Button disabled={isSubmitting} form={formId} type="submit">
            {isEditing ? t.saveTransactionAction : t.addAction}
          </Button>
        </div>
      }
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      open={open}
      title={isEditing ? t.editTransactionAction : t.newTransaction}
    >
      {error && (
        <Alert className="mb-4" variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <CashFlowTransactionForm
        bankAccounts={bankAccounts}
        earningCategories={earningCategories}
        expenseCategories={expenseCategories}
        formId={formId}
        isSubmitting={isSubmitting}
        onSubmit={onSave}
        open={open}
        t={t}
        transaction={transaction}
      />
    </TerminalResponsiveOverlay>
  );
}
