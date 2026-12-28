import { createFileRoute } from "@tanstack/react-router";
import { cashFlowEndpoints } from "~/modules/cash-flow/contracts/http/cash-flow-endpoints";
import { getServer } from "~/server/production";
import { calendarDate } from "~/shared/domain/calendar-date";
import { assertValid } from "~/shared/domain/domain-errors";
import { handleWithPhone } from "./handle-with-phone.controller";

export const Route = createFileRoute(
  "/api/v1/web/cash-flow/transfers/$transferId",
)({
  server: {
    handlers: {
      PATCH: handleWithPhone(
        cashFlowEndpoints.replaceTransfer,
        async ({ params, body, phoneNumber }) => {
          assertValid(
            body.id === params.transferId,
            "Transfer ID does not match",
          );
          await getServer().services.cashFlow.transferBetweenBankAccounts(
            { ...body, phoneNumber, date: calendarDate(body.date) },
            true,
          );
        },
      ),
      DELETE: handleWithPhone(
        cashFlowEndpoints.deleteTransfer,
        async ({ params, phoneNumber }) => {
          await getServer().services.cashFlow.deleteTransfer(
            phoneNumber,
            params.transferId,
          );
        },
      ),
    },
  },
});
