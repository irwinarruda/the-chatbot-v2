import { createFileRoute } from "@tanstack/react-router";
import { normalizeKanbanSearch } from "~/modules/kanban/client/parsers/KanbanSearch";
import { KanbanCardDetailScreen } from "~/modules/kanban/client/screens/KanbanCardDetailScreen";

export const Route = createFileRoute("/kanban/$cardId")({
  validateSearch: normalizeKanbanSearch,
  component: KanbanCardDetailRoute,
  head: () => ({
    meta: [{ title: "Card - The Chatbot" }],
  }),
});

function KanbanCardDetailRoute() {
  return (
    <KanbanCardDetailScreen
      cardId={Route.useParams().cardId}
      search={Route.useSearch()}
    />
  );
}
