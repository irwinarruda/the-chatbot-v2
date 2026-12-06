import {
  BanknoteArrowDown,
  BanknoteArrowUp,
  CalendarDays,
  Landmark,
  Tags,
} from "lucide-react";
import { type SubmitEvent, useEffect, useId, useRef, useState } from "react";
import { MoneyInput } from "~/client/shared/components/MoneyInput";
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
import type {
  CashFlowTransactionResponseDTO,
  CreateCashFlowTransactionRequestDTO,
} from "~/contracts/http/cash-flow/cash-flow";
import { CashFlowTransactionType } from "~/domain/cash-flow/cash-flow-transaction-type";

type TransactionFormErrors = {
  value?: string;
  description?: string;
  bankAccount?: string;
  category?: string;
};

const todayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function CashFlowTransactionForm({
  bankAccounts,
  earningCategories,
  expenseCategories,
  formId,
  isSubmitting,
  onSubmit,
  open,
  t,
  transaction,
}: {
  bankAccounts: string[];
  earningCategories: string[];
  expenseCategories: string[];
  formId: string;
  isSubmitting: boolean;
  onSubmit: (value: CreateCashFlowTransactionRequestDTO) => void;
  open: boolean;
  t: Dictionary["cashFlowPage"];
  transaction?: CashFlowTransactionResponseDTO;
}) {
  const [type, setType] = useState<CashFlowTransactionType>(
    CashFlowTransactionType.Expense,
  );
  const [date, setDate] = useState(todayFormatter.format(new Date()));
  const [value, setValue] = useState("");
  const [description, setDescription] = useState("");
  const [bankAccount, setBankAccount] = useState("");
  const [category, setCategory] = useState("");
  const [errors, setErrors] = useState<TransactionFormErrors>({});
  const fieldId = useId();
  const valueRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLInputElement>(null);
  const isBillPayment = Boolean(transaction?.paymentId);
  const typeCategories =
    type === CashFlowTransactionType.Expense
      ? expenseCategories
      : earningCategories;
  const categories = withCurrentOption(
    typeCategories,
    transaction?.type === type ? transaction.category : undefined,
  );
  const accounts = withCurrentOption(bankAccounts, transaction?.bankAccount);

  function onTypeSelect(nextType: CashFlowTransactionType) {
    setType(nextType);
    const nextCategories =
      nextType === CashFlowTransactionType.Expense
        ? expenseCategories
        : earningCategories;
    let nextCategory = nextCategories[0] ?? "";
    if (transaction?.type === nextType) nextCategory = transaction.category;
    setCategory(nextCategory);
    setErrors((current) => ({ ...current, category: undefined }));
  }

  function onFormSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const numericValue = Number(value);
    const nextErrors: TransactionFormErrors = {};
    if (!Number.isFinite(numericValue) || numericValue <= 0) {
      nextErrors.value = t.positiveAmountError;
    }
    if (!description.trim()) nextErrors.description = t.requiredFieldError;
    if (!bankAccount) nextErrors.bankAccount = t.requiredFieldError;
    if (!category) nextErrors.category = t.requiredFieldError;
    setErrors(nextErrors);
    if (nextErrors.value) {
      valueRef.current?.focus();
      return;
    }
    if (nextErrors.description) {
      descriptionRef.current?.focus();
      return;
    }
    if (Object.keys(nextErrors).length > 0) return;
    onSubmit({
      type,
      date,
      value: numericValue,
      category,
      description: description.trim(),
      bankAccount,
    });
  }

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (transaction) {
      setType(transaction.type);
      setDate(transaction.date);
      setValue(String(Math.abs(transaction.value)));
      setDescription(transaction.description);
      setBankAccount(transaction.bankAccount);
      setCategory(transaction.category);
      return;
    }
    setType(CashFlowTransactionType.Expense);
    setDate(todayFormatter.format(new Date()));
    setValue("");
    setDescription("");
    setBankAccount(bankAccounts[0] ?? "");
    setCategory(expenseCategories[0] ?? "");
  }, [open, bankAccounts, expenseCategories, transaction]);

  return (
    <form
      aria-busy={isSubmitting}
      className="space-y-4"
      id={formId}
      noValidate
      onSubmit={onFormSubmit}
    >
      <Field>
        <FieldLabel>{t.transactionTypeLabel}</FieldLabel>
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
          <Button
            aria-pressed={type === CashFlowTransactionType.Expense}
            className="border-transparent bg-transparent text-muted-foreground shadow-none aria-pressed:border-border aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-sm [&[aria-pressed=true]_svg]:text-destructive"
            onClick={() => onTypeSelect(CashFlowTransactionType.Expense)}
            type="button"
            variant="outline"
          >
            <BanknoteArrowDown />
            {t.expense}
          </Button>
          <Button
            aria-pressed={type === CashFlowTransactionType.Earning}
            disabled={isBillPayment}
            className="border-transparent bg-transparent text-muted-foreground shadow-none aria-pressed:border-border aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-sm [&[aria-pressed=true]_svg]:text-success"
            onClick={() => onTypeSelect(CashFlowTransactionType.Earning)}
            type="button"
            variant="outline"
          >
            <BanknoteArrowUp />
            {t.earning}
          </Button>
        </div>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field data-invalid={Boolean(errors.value)}>
          <FieldLabel htmlFor={`${fieldId}-value`}>{t.amountLabel}</FieldLabel>
          <MoneyInput
            aria-invalid={Boolean(errors.value)}
            id={`${fieldId}-value`}
            inputMode="decimal"
            min="0.01"
            onChange={(event) => {
              setValue(event.target.value);
              setErrors((current) => ({ ...current, value: undefined }));
            }}
            placeholder={t.amountPlaceholder}
            ref={valueRef}
            required
            step="0.01"
            type="number"
            value={value}
          />
          <FieldError>{errors.value}</FieldError>
        </Field>
        <Field>
          <FieldLabel htmlFor={`${fieldId}-date`}>
            <CalendarDays className="size-3.5 text-muted-foreground" />
            {t.dateLabel}
          </FieldLabel>
          <Input
            id={`${fieldId}-date`}
            onChange={(event) => setDate(event.target.value)}
            required
            type="date"
            value={date}
          />
        </Field>
      </div>
      <Field data-invalid={Boolean(errors.description)}>
        <FieldLabel htmlFor={`${fieldId}-description`}>
          {t.descriptionLabel}
        </FieldLabel>
        <Input
          aria-invalid={Boolean(errors.description)}
          id={`${fieldId}-description`}
          maxLength={160}
          onChange={(event) => {
            setDescription(event.target.value);
            setErrors((current) => ({ ...current, description: undefined }));
          }}
          placeholder={t.descriptionPlaceholder}
          ref={descriptionRef}
          required
          value={description}
        />
        <FieldError>{errors.description}</FieldError>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field data-invalid={Boolean(errors.bankAccount)}>
          <FieldLabel htmlFor={`${fieldId}-account`}>
            <Landmark className="size-3.5 text-muted-foreground" />
            {t.bankAccountLabel}
          </FieldLabel>
          <NativeSelect
            aria-invalid={Boolean(errors.bankAccount)}
            className="w-full"
            id={`${fieldId}-account`}
            onChange={(event) => {
              setBankAccount(event.target.value);
              setErrors((current) => ({
                ...current,
                bankAccount: undefined,
              }));
            }}
            required
            value={bankAccount}
          >
            {accounts.map((account) => (
              <NativeSelectOption key={account} value={account}>
                {account}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <FieldError>{errors.bankAccount}</FieldError>
        </Field>
        <Field data-invalid={Boolean(errors.category)}>
          <FieldLabel htmlFor={`${fieldId}-category`}>
            <Tags className="size-3.5 text-muted-foreground" />
            {t.categoryLabel}
          </FieldLabel>
          <NativeSelect
            aria-invalid={Boolean(errors.category)}
            className="w-full"
            id={`${fieldId}-category`}
            onChange={(event) => {
              setCategory(event.target.value);
              setErrors((current) => ({ ...current, category: undefined }));
            }}
            required
            value={category}
          >
            {categories.map((item) => (
              <NativeSelectOption key={item} value={item}>
                {item}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <FieldError>{errors.category}</FieldError>
        </Field>
      </div>
    </form>
  );
}

function withCurrentOption(options: string[], current?: string) {
  if (!current || options.includes(current)) return options;
  return [current, ...options];
}
