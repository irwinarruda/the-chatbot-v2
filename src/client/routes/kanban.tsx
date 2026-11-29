import { createFileRoute, redirect } from "@tanstack/react-router";
import { normalizeKanbanSearch } from "~/client/modules/kanban/parsers/KanbanSearch";
import { KanbanScreen } from "~/client/modules/kanban/screens/KanbanScreen";
import { useApp } from "~/client/shared/stores/app";
import { normalizeWebLoginRedirect } from "~/contracts/http/identity/web-login-navigation";

export const Route = createFileRoute("/kanban")({
  beforeLoad: async ({ location }) => {
    const { hasWebAccess } = useApp.getState();
    if (!(await hasWebAccess())) {
      throw redirect({
        to: "/login",
        search: { redirect: normalizeWebLoginRedirect(location.href) },
      });
    }
  },
  validateSearch: normalizeKanbanSearch,
  component: KanbanRoute,
  head: () => ({
    meta: [{ title: "Kanban - The Chatbot" }],
  }),
});

function KanbanRoute() {
  return <KanbanScreen search={Route.useSearch()} />;
}
