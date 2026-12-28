import type { PayMonthlyExpenseRequestDTO } from "~/modules/cash-flow/contracts/http/monthly-expense";
import { NotFoundException } from "~/server/shared/errors/application-errors";
import { calendarDate } from "~/shared/domain/calendar-date";
import { assertValid } from "~/shared/domain/domain-errors";
import type { CashFlowService } from "./cash-flow.service";
import type { MonthlyExpenseService } from "./monthly-expense.service";

export class MonthlyExpensePaymentService {
  constructor(
    private readonly monthlyExpenses: MonthlyExpenseService,
    private readonly cashFlow: CashFlowService,
  ) {}

  async payUnpaidFromAccount(
    idUser: string,
    phoneNumber: string,
    id: string,
    dto: PayMonthlyExpenseRequestDTO,
  ) {
    const items = await this.monthlyExpenses.listMonthlyExpenses(
      idUser,
      dto.month,
    );
    assertValid(
      !items.find((entry) => entry.expense.id === id)?.isPaid,
      `This bill is already marked as paid in ${dto.month}. Mark it as unpaid first if the payment is not in the spreadsheet yet.`,
    );
    return this.payFromAccount(idUser, phoneNumber, id, dto);
  }

  async payFromAccount(
    idUser: string,
    phoneNumber: string,
    id: string,
    dto: PayMonthlyExpenseRequestDTO,
  ) {
    const items = await this.monthlyExpenses.listMonthlyExpenses(
      idUser,
      dto.month,
    );
    const item = items.find((entry) => entry.expense.id === id);
    if (!item) throw new NotFoundException("Monthly expense not found");
    assertValid(
      item.expense.expectedAmount,
      "Set the bill amount before paying from an account",
    );
    const transaction = await this.cashFlow.payBill(
      {
        phoneNumber,
        bankAccount: dto.bankAccount,
        category: dto.category,
        date: calendarDate(dto.date),
        value: item.expense.expectedAmount,
        description: item.expense.name,
      },
      `${id}:${dto.month}`,
    );
    const recordedCategory = transaction.category.trim();
    const recordedAccount = transaction.bankAccount.trim();
    const category =
      recordedCategory && recordedCategory !== item.expense.category
        ? recordedCategory
        : undefined;
    const defaultBankAccount =
      recordedAccount && !item.expense.defaultBankAccount
        ? recordedAccount
        : undefined;
    if (category || defaultBankAccount) {
      await this.monthlyExpenses.saveMonthlyExpensePaymentDetails({
        idUser,
        id,
        month: dto.month,
        category,
        defaultBankAccount,
      });
    }
    return this.monthlyExpenses.setMonthlyExpensePaid(
      idUser,
      id,
      true,
      dto.month,
      transaction.date,
    );
  }
}
