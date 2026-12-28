import { createFileRoute } from "@tanstack/react-router";
import { monthlyExpenseEndpoints } from "~/modules/cash-flow/contracts/http/monthly-expense-endpoints";
import { toMonthlyExpenseResponse } from "~/modules/cash-flow/contracts/http/monthly-expense-mapper";
import { getServer } from "~/server/production";
import { handleWithPhone } from "./handle-with-phone.controller";

export const Route = createFileRoute(
  "/api/v1/web/monthly-expenses/$expenseId/bank-payment",
)({
  server: {
    handlers: {
      POST: handleWithPhone(
        monthlyExpenseEndpoints.payFromAccount,
        async ({ params, body, context, phoneNumber }) => {
          const { monthlyExpensePayments } = getServer().services;
          const expense = await monthlyExpensePayments.payFromAccount(
            context.webAuth.userId,
            phoneNumber,
            params.expenseId,
            body,
          );
          return { expense: toMonthlyExpenseResponse(expense) };
        },
      ),
    },
  },
});
