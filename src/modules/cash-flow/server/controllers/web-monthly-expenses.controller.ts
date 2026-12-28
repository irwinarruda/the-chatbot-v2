import { createFileRoute } from "@tanstack/react-router";
import { monthlyExpenseEndpoints } from "~/modules/cash-flow/contracts/http/monthly-expense-endpoints";
import { toMonthlyExpenseResponse } from "~/modules/cash-flow/contracts/http/monthly-expense-mapper";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";
import { requireWebUser } from "~/server/shared/http/utils/web-user";

export const Route = createFileRoute("/api/v1/web/monthly-expenses")({
  server: {
    handlers: {
      GET: handle(monthlyExpenseEndpoints.list, async ({ query, context }) => {
        const { monthlyExpenses } = getServer().services;
        const expenses = await monthlyExpenses.listMonthlyExpenses(
          requireWebUser(context).id,
          query.month,
        );
        return {
          month: query.month ?? monthlyExpenses.currentMonth(),
          expenses: expenses.map(toMonthlyExpenseResponse),
        };
      }),
      POST: handle(
        monthlyExpenseEndpoints.create,
        async ({ body, context }) => {
          const { monthlyExpenses } = getServer().services;
          const expense = await monthlyExpenses.createMonthlyExpense({
            ...body,
            idUser: requireWebUser(context).id,
          });
          return { expense: toMonthlyExpenseResponse(expense) };
        },
      ),
    },
  },
});
