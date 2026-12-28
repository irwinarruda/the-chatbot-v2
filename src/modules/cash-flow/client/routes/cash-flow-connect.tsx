import { createFileRoute } from "@tanstack/react-router";
import { normalizeCashFlowConnectSearch } from "~/modules/cash-flow/client/parsers/CashFlowConnectSearch";
import { CashFlowConnectScreen } from "~/modules/cash-flow/client/screens/CashFlowConnectScreen";
import { requireWebAccess } from "~/modules/identity/client/routes/requireWebAccess";

export const Route = createFileRoute("/cash-flow/connect")({
  beforeLoad: requireWebAccess,
  validateSearch: normalizeCashFlowConnectSearch,
  component: CashFlowConnectRoute,
  head: () => ({ meta: [{ title: "Connect spreadsheet - The Chatbot" }] }),
});

function CashFlowConnectRoute() {
  return <CashFlowConnectScreen search={Route.useSearch()} />;
}
