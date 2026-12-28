import { createFileRoute } from "@tanstack/react-router";
import { normalizeBillsSearch } from "~/modules/cash-flow/client/parsers/BillsSearch";
import { BillsScreen } from "~/modules/cash-flow/client/screens/BillsScreen";
import { requireWebAccess } from "~/modules/identity/client/routes/requireWebAccess";

export const Route = createFileRoute("/bills")({
  beforeLoad: requireWebAccess,
  validateSearch: normalizeBillsSearch,
  component: BillsRoute,
  head: () => ({
    meta: [{ title: "Monthly bills - The Chatbot" }],
  }),
});

function BillsRoute() {
  return <BillsScreen search={Route.useSearch()} />;
}
