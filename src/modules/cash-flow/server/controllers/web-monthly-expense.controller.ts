import { createFileRoute } from "@tanstack/react-router";
import { monthlyExpenseEndpoints } from "~/modules/cash-flow/contracts/http/monthly-expense-endpoints";
import { toMonthlyExpenseResponse } from "~/modules/cash-flow/contracts/http/monthly-expense-mapper";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";
import { requireWebUser } from "~/server/shared/http/utils/web-user";

export const Route = createFileRoute("/api/v1/web/monthly-expenses/$expenseId")(
  {
    server: {
      handlers: {
        PATCH: handle(
          monthlyExpenseEndpoints.update,
          async ({ params, body, context }) => {
            const { monthlyExpenses } = getServer().services;
            const expense = await monthlyExpenses.updateMonthlyExpense({
              idUser: requireWebUser(context).id,
              id: params.expenseId,
              name: body.name,
              expectedAmount: body.expectedAmount ?? undefined,
              clearExpectedAmount: body.expectedAmount === null,
              dueDay: body.dueDay ?? undefined,
              clearDueDay: body.dueDay === null,
              category: body.category ?? undefined,
              clearCategory: body.category === null,
              defaultBankAccount: body.defaultBankAccount ?? undefined,
              clearDefaultBankAccount: body.defaultBankAccount === null,
              month: body.month,
            });
            return { expense: toMonthlyExpenseResponse(expense) };
          },
        ),
        DELETE: handle(
          monthlyExpenseEndpoints.archive,
          async ({ params, context }) => {
            await getServer().services.monthlyExpenses.archiveMonthlyExpense(
              requireWebUser(context).id,
              params.expenseId,
            );
          },
        ),
      },
    },
  },
);
