import { createFileRoute } from "@tanstack/react-router";
import { normalizeCashFlowSearch } from "~/modules/cash-flow/client/parsers/CashFlowSearch";
import { CashFlowScreen } from "~/modules/cash-flow/client/screens/CashFlowScreen";
import { requireWebAccess } from "~/modules/identity/client/routes/requireWebAccess";

export const Route = createFileRoute("/cash-flow")({
  beforeLoad: requireWebAccess,
  validateSearch: normalizeCashFlowSearch,
  component: CashFlowRoute,
  head: () => ({ meta: [{ title: "Cash flow - The Chatbot" }] }),
});

function CashFlowRoute() {
  return <CashFlowScreen search={Route.useSearch()} />;
}
