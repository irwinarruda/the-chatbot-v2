import { createFileRoute } from "@tanstack/react-router";
import { cashFlowEndpoints } from "~/modules/cash-flow/contracts/http/cash-flow-endpoints";
import { getServer } from "~/server/production";
import { calendarDate } from "~/shared/domain/calendar-date";
import { handleWithPhone } from "./handle-with-phone.controller";

export const Route = createFileRoute("/api/v1/web/cash-flow/transfers")({
  server: {
    handlers: {
      POST: handleWithPhone(
        cashFlowEndpoints.createTransfer,
        async ({ body, phoneNumber }) => {
          await getServer().services.cashFlow.transferBetweenBankAccounts({
            ...body,
            phoneNumber,
            date: calendarDate(body.date),
          });
        },
      ),
    },
  },
});
