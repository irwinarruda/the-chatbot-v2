import { z } from "zod";
import { defineEndpoint } from "~/shared/contracts/http/endpoint";
import {
  CreateMonthlyExpenseRequestDTO,
  MonthlyExpenseItemResponseDTO,
  MonthlyExpenseMonthDTO,
  MonthlyExpensesResponseDTO,
  PayMonthlyExpenseRequestDTO,
  SetMonthlyExpensePaidRequestDTO,
  UpdateMonthlyExpenseRequestDTO,
} from "./monthly-expense";

const params = z.object({ expenseId: z.uuid() });

export const monthlyExpenseEndpoints = {
  list: defineEndpoint({
    method: "GET",
    path: "/api/v1/web/monthly-expenses",
    query: z.object({ month: MonthlyExpenseMonthDTO.optional() }),
    result: MonthlyExpensesResponseDTO,
  }),
  create: defineEndpoint({
    method: "POST",
    path: "/api/v1/web/monthly-expenses",
    body: CreateMonthlyExpenseRequestDTO,
    result: MonthlyExpenseItemResponseDTO,
  }),
  update: defineEndpoint({
    method: "PATCH",
    path: "/api/v1/web/monthly-expenses/$expenseId",
    params,
    body: UpdateMonthlyExpenseRequestDTO,
    result: MonthlyExpenseItemResponseDTO,
  }),
  archive: defineEndpoint({
    method: "DELETE",
    path: "/api/v1/web/monthly-expenses/$expenseId",
    params,
  }),
  setPaid: defineEndpoint({
    method: "PATCH",
    path: "/api/v1/web/monthly-expenses/$expenseId/payment",
    params,
    body: SetMonthlyExpensePaidRequestDTO,
    result: MonthlyExpenseItemResponseDTO,
  }),
  payFromAccount: defineEndpoint({
    method: "POST",
    path: "/api/v1/web/monthly-expenses/$expenseId/bank-payment",
    params,
    body: PayMonthlyExpenseRequestDTO,
    result: MonthlyExpenseItemResponseDTO,
  }),
};
