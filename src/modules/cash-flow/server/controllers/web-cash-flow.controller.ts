import { createFileRoute } from "@tanstack/react-router";
import { cashFlowEndpoints } from "~/modules/cash-flow/contracts/http/cash-flow-endpoints";
import { toCashFlowDashboardResponse } from "~/modules/cash-flow/contracts/http/cash-flow-mapper";
import { getServer } from "~/server/production";
import { handleWithPhone } from "./handle-with-phone.controller";

export const Route = createFileRoute("/api/v1/web/cash-flow")({
  server: {
    handlers: {
      GET: handleWithPhone(
        cashFlowEndpoints.getDashboard,
        async ({ phoneNumber }) => {
          const { cashFlow } = getServer().services;
          return toCashFlowDashboardResponse(
            await cashFlow.getDashboard(phoneNumber),
          );
        },
      ),
    },
  },
});
