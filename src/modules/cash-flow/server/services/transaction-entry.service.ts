import type { CashFlowUpdateTransactionDTO } from "~/modules/cash-flow/domain/cash-flow-commands";
import { CashFlowTransactionType } from "~/modules/cash-flow/domain/cash-flow-transaction-type";
import type { MonthlyExpenseItemDTO } from "~/modules/cash-flow/domain/monthly-expense-commands";
import type { CashFlowService } from "~/modules/cash-flow/server/services/cash-flow.service";
import type { MonthlyExpenseService } from "~/modules/cash-flow/server/services/monthly-expense.service";
import type { TransactionClassifierService } from "~/modules/cash-flow/server/services/transaction-classifier.service";
import type { AiModelSelectionDTO } from "~/modules/chat/domain/ai-chat";
import type {
  InCallOrder,
  OncePerRound,
} from "~/modules/chat/server/services/tool-executor.service";
import { assertValid } from "~/shared/domain/domain-errors";

interface DescribedEntryDTO {
  idUser: string;
  phoneNumber: string;
  userMessage: string;
  date: Date;
  model?: AiModelSelectionDTO;
  inCallOrder?: InCallOrder;
  oncePerRound?: OncePerRound;
}

interface DescribedTransactionDTO extends DescribedEntryDTO {
  type: CashFlowTransactionType;
  value: number;
}

interface DescribedTransferDTO extends DescribedEntryDTO {
  value: number;
}

interface DescribedBalanceDTO extends DescribedEntryDTO {
  currentBalance: number;
}

export class TransactionEntryService {
  constructor(
    private readonly cashFlow: CashFlowService,
    private readonly monthlyExpenses: MonthlyExpenseService,
    private readonly classifier: TransactionClassifierService,
  ) {}

  async addTransaction(dto: DescribedTransactionDTO) {
    const lists = await this.loadLists(dto);
    const categories =
      dto.type === CashFlowTransactionType.Expense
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
    await inCallOrder(() =>
      this.cashFlow.addTransaction({ ...transaction, type: dto.type }),
    );
    let unpaidMonthlyExpenses: MonthlyExpenseItemDTO[] = [];
    if (dto.type === CashFlowTransactionType.Expense) {
      const monthlyExpenses = await this.monthlyExpenses.listMonthlyExpenses(
        dto.idUser,
      );
      unpaidMonthlyExpenses = monthlyExpenses.filter((item) => !item.isPaid);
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
    assertValid(
      categories.includes(next.category) ||
        (isSameType && next.category === current.category),
      `"${next.category}" is not one of the ${next.type} categories: ${categories.join(", ")}`,
    );
    assertValid(
      lists.bankAccounts.includes(next.bankAccount) ||
        next.bankAccount === current.bankAccount,
      `"${next.bankAccount}" is not one of the bank accounts: ${lists.bankAccounts.join(", ")}`,
    );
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
      CashFlowTransactionType.Earning,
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
