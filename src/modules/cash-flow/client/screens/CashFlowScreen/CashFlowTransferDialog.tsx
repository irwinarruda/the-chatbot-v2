import {
  ArrowRight,
  ArrowRightLeft,
  CalendarDays,
  Landmark,
} from "lucide-react";
import { type SubmitEvent, useId, useState } from "react";
import { MoneyInput } from "~/client/shared/components/MoneyInput";
import { TerminalResponsiveOverlay } from "~/client/shared/components/terminal/TerminalResponsiveOverlay";
import { Alert, AlertDescription } from "~/client/shared/components/ui/alert";
import { Button } from "~/client/shared/components/ui/button";
import {
  Field,
  FieldError,
  FieldLabel,
} from "~/client/shared/components/ui/field";
import { Input } from "~/client/shared/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "~/client/shared/components/ui/native-select";
import type { Dictionary } from "~/client/shared/i18n/dictionary";
import { SaveCashFlowTransferRequestDTO } from "~/modules/cash-flow/contracts/http/cash-flow-transfer";

export function CashFlowTransferDialog({
  bankAccounts,
  initialValue,
  isEditing,
  isSubmitting,
  error,
  onClose,
  onSave,
  t,
}: {
  bankAccounts: string[];
  initialValue: SaveCashFlowTransferRequestDTO;
  isEditing: boolean;
  isSubmitting: boolean;
  error?: string;
  onClose: () => void;
  onSave: (value: SaveCashFlowTransferRequestDTO) => void;
  t: Dictionary["cashFlowPage"];
}) {
  const formId = useId();
  const [from, setFrom] = useState(initialValue.from);
  const [to, setTo] = useState(initialValue.to);
  const [value, setValue] = useState(
    initialValue.value ? String(initialValue.value) : "",
  );
  const [date, setDate] = useState(initialValue.date);
  const [description, setDescription] = useState(initialValue.description);
  const [hasValidationError, setHasValidationError] = useState(false);
  const isSameAccount = Boolean(from && from === to);

  function onFormSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = SaveCashFlowTransferRequestDTO.safeParse({
      id: initialValue.id,
      from,
      to,
      value: Number(value),
      date,
      description,
    });
    setHasValidationError(!parsed.success);
    if (parsed.success) onSave(parsed.data);
  }

  return (
    <TerminalResponsiveOverlay
      closeLabel={t.closeAction}
      description={t.transferHint}
      footer={
        <div className="grid w-full grid-cols-2 gap-2 sm:ml-auto sm:flex sm:w-auto">
          <Button
            disabled={isSubmitting}
            onClick={onClose}
            type="button"
            variant="outline"
          >
            {t.cancelAction}
          </Button>
          <Button
            disabled={isSubmitting || bankAccounts.length < 2 || isSameAccount}
            form={formId}
            type="submit"
          >
            <ArrowRightLeft />
            {t.transferSaveAction}
          </Button>
        </div>
      }
      onOpenChange={(open) => {
        if (!open && !isSubmitting) onClose();
      }}
      open
      title={isEditing ? t.transferEditAction : t.transferAction}
    >
      <form
        aria-busy={isSubmitting}
        className="space-y-4"
        id={formId}
        onSubmit={onFormSubmit}
      >
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {bankAccounts.length < 2 && (
          <Alert>
            <AlertDescription>{t.transferAccountsHint}</AlertDescription>
          </Alert>
        )}
        <fieldset className="space-y-4" disabled={isSubmitting}>
          <div className="grid items-start gap-3 rounded-lg border border-border bg-muted/30 p-3 sm:grid-cols-[1fr_auto_1fr]">
            <Field>
              <FieldLabel htmlFor={`${formId}-from`}>
                <Landmark className="size-3.5 text-muted-foreground" />
                {t.sourceAccountLabel}
              </FieldLabel>
              <NativeSelect
                className="w-full"
                id={`${formId}-from`}
                onChange={(event) => setFrom(event.target.value)}
                required
                value={from}
              >
                <NativeSelectOption value="">
                  {t.selectAccount}
                </NativeSelectOption>
                {bankAccounts.map((account) => (
                  <NativeSelectOption key={account} value={account}>
                    {account}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <ArrowRight
              aria-hidden="true"
              className="hidden size-4 self-center text-brand-text sm:block"
            />
            <Field data-invalid={isSameAccount}>
              <FieldLabel htmlFor={`${formId}-to`}>
                <Landmark className="size-3.5 text-muted-foreground" />
                {t.destinationAccountLabel}
              </FieldLabel>
              <NativeSelect
                aria-invalid={isSameAccount}
                className="w-full"
                id={`${formId}-to`}
                onChange={(event) => setTo(event.target.value)}
                required
                value={to}
              >
                <NativeSelectOption value="">
                  {t.selectAccount}
                </NativeSelectOption>
                {bankAccounts.map((account) => (
                  <NativeSelectOption
                    disabled={account === from}
                    key={account}
                    value={account}
                  >
                    {account}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              {isSameAccount && <FieldError>{t.sameAccountError}</FieldError>}
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor={`${formId}-amount`}>
                {t.amountLabel}
              </FieldLabel>
              <MoneyInput
                id={`${formId}-amount`}
                inputMode="decimal"
                min="0.01"
                onChange={(event) => setValue(event.target.value)}
                placeholder={t.amountPlaceholder}
                required
                step="0.01"
                type="number"
                value={value}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${formId}-date`}>
                <CalendarDays className="size-3.5 text-muted-foreground" />
                {t.dateLabel}
              </FieldLabel>
              <Input
                id={`${formId}-date`}
                onChange={(event) => setDate(event.target.value)}
                required
                type="date"
                value={date}
              />
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor={`${formId}-description`}>
              {t.optionalDescription}
            </FieldLabel>
            <Input
              id={`${formId}-description`}
              maxLength={160}
              onChange={(event) => setDescription(event.target.value)}
              value={description}
            />
          </Field>
        </fieldset>
        {hasValidationError && (
          <FieldError>{t.transferValidationError}</FieldError>
        )}
      </form>
    </TerminalResponsiveOverlay>
  );
}
