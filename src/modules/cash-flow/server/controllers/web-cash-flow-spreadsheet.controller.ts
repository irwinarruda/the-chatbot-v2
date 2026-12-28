import { createFileRoute } from "@tanstack/react-router";
import { cashFlowEndpoints } from "~/modules/cash-flow/contracts/http/cash-flow-endpoints";
import { getServer } from "~/server/production";
import { handleWithPhone } from "./handle-with-phone.controller";

export const Route = createFileRoute("/api/v1/web/cash-flow/spreadsheet")({
  server: {
    handlers: {
      GET: handleWithPhone(
        cashFlowEndpoints.getSpreadsheetPicker,
        async ({ phoneNumber }) =>
          getServer().services.cashFlow.getSpreadsheetPicker(phoneNumber),
      ),
      PUT: handleWithPhone(
        cashFlowEndpoints.connectSpreadsheet,
        async ({ body, phoneNumber }) => {
          await getServer().services.cashFlow.addSpreadsheetUrl(
            phoneNumber,
            body.url,
          );
        },
      ),
    },
  },
});
