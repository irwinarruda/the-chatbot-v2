import { createFileRoute } from "@tanstack/react-router";
import { monthlyExpenseEndpoints } from "~/modules/cash-flow/contracts/http/monthly-expense-endpoints";
import { toMonthlyExpenseResponse } from "~/modules/cash-flow/contracts/http/monthly-expense-mapper";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";
import { requireWebUser } from "~/server/shared/http/utils/web-user";

export const Route = createFileRoute(
  "/api/v1/web/monthly-expenses/$expenseId/payment",
)({
  server: {
    handlers: {
      PATCH: handle(
        monthlyExpenseEndpoints.setPaid,
        async ({ params, body, context }) => {
          const { monthlyExpenses } = getServer().services;
          const expense = await monthlyExpenses.setMonthlyExpensePaid(
            requireWebUser(context).id,
            params.expenseId,
            body.isPaid,
            body.month,
          );
          return { expense: toMonthlyExpenseResponse(expense) };
        },
      ),
    },
  },
});
