import type { CashFlowUpdateTransactionDTO } from "~/domain/cash-flow/cash-flow-commands";
import { CashFlowTransactionType } from "~/domain/cash-flow/cash-flow-transaction-type";
import type { MonthlyExpenseItemDTO } from "~/domain/cash-flow/monthly-expense-commands";
import { ValidationException } from "~/domain/shared/domain-errors";
import type { CashFlowService } from "~/server/modules/cash-flow/services/cash-flow.service";
import type { MonthlyExpenseService } from "~/server/modules/cash-flow/services/monthly-expense.service";
import type { TransactionClassifierService } from "~/server/modules/cash-flow/services/transaction-classifier.service";
import type { AiModelSelectionDTO } from "~/server/modules/chat/gateways/ai-chat";
import type {
  InCallOrder,
  OncePerRound,
} from "~/server/modules/chat/services/tool-executor.service";

export interface DescribedEntryDTO {
  idUser: string;
  phoneNumber: string;
  userMessage: string;
  date: Date;
  model?: AiModelSelectionDTO;
  inCallOrder?: InCallOrder;
  oncePerRound?: OncePerRound;
}

export interface DescribedTransactionDTO extends DescribedEntryDTO {
  type: "Expense" | "Earning";
  value: number;
}

export interface DescribedTransferDTO extends DescribedEntryDTO {
  value: number;
}

export interface DescribedBalanceDTO extends DescribedEntryDTO {
  currentBalance: number;
}

export class TransactionEntryService {
  constructor(
    private cashFlow: CashFlowService,
    private monthlyExpenses: MonthlyExpenseService,
    private classifier: TransactionClassifierService,
  ) {}

  async addTransaction(dto: DescribedTransactionDTO) {
    const lists = await this.loadLists(dto);
    const categories =
      dto.type === "Expense"
        ? lists.expenseCategories
        : lists.earningCategories;
    const parsed = await this.classifier.classifyTransaction(
      dto.type,
      dto.userMessage,
      dto.value,
      categories,
      lists.bankAccounts,
      dto.idUser,
      dto.model,
    );
    const transaction = {
      phoneNumber: dto.phoneNumber,
      date: dto.date,
      value: dto.value,
      category: parsed.category,
      description: parsed.description,
      bankAccount: parsed.bank_account,
    };
    const inCallOrder = dto.inCallOrder ?? runNow;
    let unpaidMonthlyExpenses: MonthlyExpenseItemDTO[] = [];
    if (dto.type === "Expense") {
      await inCallOrder(() => this.cashFlow.addExpense(transaction));
      const monthlyExpenses = await this.monthlyExpenses.listMonthlyExpenses(
        dto.idUser,
      );
      unpaidMonthlyExpenses = monthlyExpenses.filter((item) => !item.isPaid);
    } else {
      await inCallOrder(() => this.cashFlow.addEarning(transaction));
    }
    return { ...transaction, unpaidMonthlyExpenses };
  }

  async correctTransaction(dto: CashFlowUpdateTransactionDTO): Promise<void> {
    const { current, next } = dto;
    const lists = await this.cashFlow.getLists(dto.phoneNumber);
    const isExpense = next.type === CashFlowTransactionType.Expense;
    const isSameType = current.value < 0 === isExpense;
    const categories = isExpense
      ? lists.expenseCategories
      : lists.earningCategories;
    if (
      !categories.includes(next.category) &&
      !(isSameType && next.category === current.category)
    ) {
      throw new ValidationException(
        `"${next.category}" is not one of the ${next.type} categories: ${categories.join(", ")}`,
      );
    }
    if (
      !lists.bankAccounts.includes(next.bankAccount) &&
      next.bankAccount !== current.bankAccount
    ) {
      throw new ValidationException(
        `"${next.bankAccount}" is not one of the bank accounts: ${lists.bankAccounts.join(", ")}`,
      );
    }
    await this.cashFlow.updateTransaction(dto);
  }

  async transfer(dto: DescribedTransferDTO) {
    const { bankAccounts } = await this.loadLists(dto);
    const parsed = await this.classifier.classifyTransfer(
      dto.userMessage,
      dto.value,
      bankAccounts,
      dto.idUser,
      dto.model,
    );
    const inCallOrder = dto.inCallOrder ?? runNow;
    const category = await inCallOrder(() =>
      this.cashFlow.transferBetweenBankAccounts({
        phoneNumber: dto.phoneNumber,
        date: dto.date,
        value: dto.value,
        description: parsed.description,
        from: parsed.from,
        to: parsed.to,
      }),
    );
    return {
      from: parsed.from,
      to: parsed.to,
      category,
      description: parsed.description,
      date: dto.date,
      value: dto.value,
    };
  }

  async syncBalance(dto: DescribedBalanceDTO): Promise<void> {
    const { categories, bankAccounts } =
      await this.cashFlow.getCategoriesAndBankAccounts(dto.phoneNumber);
    const parsed = await this.classifier.classifyTransaction(
      "Earning",
      dto.userMessage,
      dto.currentBalance,
      categories,
      bankAccounts,
      dto.idUser,
      dto.model,
    );
    await this.cashFlow.syncBankAccountBalance({
      phoneNumber: dto.phoneNumber,
      bankAccount: parsed.bank_account,
      currentBalance: dto.currentBalance,
      category: parsed.category,
      description: parsed.description,
      date: dto.date,
    });
  }

  private loadLists(dto: DescribedEntryDTO) {
    const load = () => this.cashFlow.getLists(dto.phoneNumber);
    return dto.oncePerRound?.("cash-flow-lists", load) ?? load();
  }
}

function runNow<T>(write: () => Promise<T>): Promise<T> {
  return write();
}
