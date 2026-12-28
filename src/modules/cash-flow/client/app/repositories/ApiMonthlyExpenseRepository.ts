import type { ApiClient } from "~/client/shared/app/gateways/ApiClient";
import type { IMonthlyExpenseRepository } from "~/modules/cash-flow/client/app/repositories/IMonthlyExpenseRepository";
import type {
  CreateMonthlyExpenseRequestDTO,
  PayMonthlyExpenseRequestDTO,
  SetMonthlyExpensePaidRequestDTO,
  UpdateMonthlyExpenseRequestDTO,
} from "~/modules/cash-flow/contracts/http/monthly-expense";
import { monthlyExpenseEndpoints } from "~/modules/cash-flow/contracts/http/monthly-expense-endpoints";

export class ApiMonthlyExpenseRepository implements IMonthlyExpenseRepository {
  constructor(private readonly client: ApiClient) {}

  async list(month?: string) {
    return this.client.call(monthlyExpenseEndpoints.list, {
      query: { month: month || undefined },
    });
  }

  async create(body: CreateMonthlyExpenseRequestDTO) {
    const { expense } = await this.client.call(monthlyExpenseEndpoints.create, {
      body,
    });
    return expense;
  }

  async update(expenseId: string, body: UpdateMonthlyExpenseRequestDTO) {
    const { expense } = await this.client.call(monthlyExpenseEndpoints.update, {
      params: { expenseId },
      body,
    });
    return expense;
  }

  async archive(expenseId: string) {
    await this.client.call(monthlyExpenseEndpoints.archive, {
      params: { expenseId },
    });
  }

  async setPaid(expenseId: string, body: SetMonthlyExpensePaidRequestDTO) {
    const { expense } = await this.client.call(
      monthlyExpenseEndpoints.setPaid,
      { params: { expenseId }, body },
    );
    return expense;
  }

  async payFromAccount(expenseId: string, body: PayMonthlyExpenseRequestDTO) {
    const { expense } = await this.client.call(
      monthlyExpenseEndpoints.payFromAccount,
      { params: { expenseId }, body },
    );
    return expense;
  }
}
