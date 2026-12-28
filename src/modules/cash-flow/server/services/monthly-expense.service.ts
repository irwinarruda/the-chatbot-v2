import {
  type CreateMonthlyExpenseRequestDTO,
  MonthlyExpenseMonthDTO,
} from "~/modules/cash-flow/contracts/http/monthly-expense";
import { formatCashFlowDate } from "~/modules/cash-flow/domain/cash-flow-date";
import { MonthlyExpense } from "~/modules/cash-flow/domain/monthly-expense";
import type {
  MonthlyExpenseItemDTO,
  SaveMonthlyExpensePaymentDetailsDTO,
  UpdateMonthlyExpenseDTO,
} from "~/modules/cash-flow/domain/monthly-expense-commands";
import type { MonthlyExpenseRepository } from "~/modules/cash-flow/server/repositories/monthly-expense.repository";
import { NotFoundException } from "~/server/shared/errors/application-errors";
import { assertValid } from "~/shared/domain/domain-errors";

export class MonthlyExpenseService {
  constructor(
    private readonly expenses: MonthlyExpenseRepository,
    private readonly clock: () => Date,
  ) {}

  currentMonth(): string {
    return formatCashFlowDate(this.clock()).slice(0, 7);
  }

  async listMonthlyExpenses(
    idUser: string,
    month = this.currentMonth(),
  ): Promise<MonthlyExpenseItemDTO[]> {
    assertMonth(month);
    return this.expenses.list(idUser, month);
  }

  async createMonthlyExpense(
    dto: CreateMonthlyExpenseRequestDTO & { idUser: string },
  ): Promise<MonthlyExpenseItemDTO> {
    const expense = new MonthlyExpense(dto);
    const month = dto.month ?? this.currentMonth();
    assertMonth(month);
    await this.expenses.create(expense, month);
    return this.getMonthlyExpense(dto.idUser, expense.id, month);
  }

  async updateMonthlyExpense(
    dto: UpdateMonthlyExpenseDTO,
  ): Promise<MonthlyExpenseItemDTO> {
    const month = dto.month ?? this.currentMonth();
    const { expense } = await this.getMonthlyExpense(dto.idUser, dto.id, month);
    if (dto.name !== undefined) expense.rename(dto.name);
    if (dto.clearExpectedAmount) {
      expense.changeExpectedAmount(undefined);
    } else if (dto.expectedAmount !== undefined) {
      expense.changeExpectedAmount(dto.expectedAmount);
    }
    if (dto.clearDueDay) {
      expense.changeDueDay(undefined);
    } else if (dto.dueDay !== undefined) {
      expense.changeDueDay(dto.dueDay);
    }
    if (dto.clearCategory) {
      expense.changeCategory(undefined);
    } else if (dto.category !== undefined) {
      expense.changeCategory(dto.category);
    }
    if (dto.clearDefaultBankAccount) {
      expense.changeDefaultBankAccount(undefined);
    } else if (dto.defaultBankAccount !== undefined) {
      expense.changeDefaultBankAccount(dto.defaultBankAccount);
    }
    expense.updatedAt = this.clock();
    await this.expenses.saveVersion(expense, month);
    return this.getMonthlyExpense(dto.idUser, dto.id, month);
  }

  async saveMonthlyExpensePaymentDetails(
    dto: SaveMonthlyExpensePaymentDetailsDTO,
  ): Promise<void> {
    const { expense } = await this.getMonthlyExpense(
      dto.idUser,
      dto.id,
      dto.month,
    );
    if (dto.category !== undefined) expense.changeCategory(dto.category);
    if (dto.defaultBankAccount !== undefined) {
      expense.changeDefaultBankAccount(dto.defaultBankAccount);
    }
    expense.updatedAt = this.clock();
    await this.expenses.savePaymentDetails(expense, dto.month);
  }

  async archiveMonthlyExpense(idUser: string, id: string): Promise<void> {
    const isArchived = await this.expenses.archive(idUser, id, this.clock());
    if (!isArchived) throw new NotFoundException("Monthly expense not found");
  }

  async setMonthlyExpensePaid(
    idUser: string,
    id: string,
    isPaid: boolean,
    month = this.currentMonth(),
    paidAt?: Date,
  ): Promise<MonthlyExpenseItemDTO> {
    await this.getMonthlyExpense(idUser, id, month);
    if (isPaid) {
      await this.expenses.markPaid(id, month, paidAt, this.clock());
    } else {
      await this.expenses.unmarkPaid(id, month);
    }
    return this.getMonthlyExpense(idUser, id, month);
  }

  private async getMonthlyExpense(
    idUser: string,
    id: string,
    month: string,
  ): Promise<MonthlyExpenseItemDTO> {
    assertMonth(month);
    const item = await this.expenses.get(idUser, id, month);
    if (!item) throw new NotFoundException("Monthly expense not found");
    return item;
  }
}

function assertMonth(month: string): void {
  assertValid(
    MonthlyExpenseMonthDTO.safeParse(month).success,
    "Monthly expense month is invalid",
  );
}
