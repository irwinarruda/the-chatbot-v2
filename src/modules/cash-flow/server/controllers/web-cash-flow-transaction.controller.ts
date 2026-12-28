import { createFileRoute } from "@tanstack/react-router";
import { cashFlowEndpoints } from "~/modules/cash-flow/contracts/http/cash-flow-endpoints";
import { getServer } from "~/server/production";
import { calendarDate } from "~/shared/domain/calendar-date";
import { handleWithPhone } from "./handle-with-phone.controller";

export const Route = createFileRoute(
  "/api/v1/web/cash-flow/transactions/$position",
)({
  server: {
    handlers: {
      PATCH: handleWithPhone(
        cashFlowEndpoints.updateTransaction,
        async ({ params, body: { current, next }, phoneNumber }) => {
          await getServer().services.cashFlow.updateTransaction({
            phoneNumber,
            position: params.position,
            current: { ...current, date: calendarDate(current.date) },
            next: { ...next, date: calendarDate(next.date) },
          });
        },
      ),
      DELETE: handleWithPhone(
        cashFlowEndpoints.deleteTransaction,
        async ({ params, body, phoneNumber }) => {
          await getServer().services.cashFlow.deleteTransaction({
            ...body,
            phoneNumber,
            position: params.position,
            date: calendarDate(body.date),
          });
        },
      ),
    },
  },
});
