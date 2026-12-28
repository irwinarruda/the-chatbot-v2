import { createFileRoute } from "@tanstack/react-router";
import { requireWebAccess } from "~/modules/identity/client/routes/requireWebAccess";
import { normalizeKanbanSearch } from "~/modules/kanban/client/parsers/KanbanSearch";
import { KanbanScreen } from "~/modules/kanban/client/screens/KanbanScreen";

export const Route = createFileRoute("/kanban")({
  beforeLoad: requireWebAccess,
  validateSearch: normalizeKanbanSearch,
  component: KanbanRoute,
  head: () => ({
    meta: [{ title: "Kanban - The Chatbot" }],
  }),
});

function KanbanRoute() {
  return <KanbanScreen search={Route.useSearch()} />;
}
