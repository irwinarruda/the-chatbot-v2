import { createFileRoute } from "@tanstack/react-router";
import { requireWebAccess } from "~/modules/identity/client/routes/requireWebAccess";
import { normalizeTodoSearch } from "~/modules/todos/client/parsers/TodoSearch";
import { TodoScreen } from "~/modules/todos/client/screens/TodoScreen";

export const Route = createFileRoute("/todo")({
  beforeLoad: requireWebAccess,
  validateSearch: normalizeTodoSearch,
  component: TodoRoute,
  head: () => ({
    meta: [{ title: "Todos - The Chatbot" }],
  }),
});

function TodoRoute() {
  return <TodoScreen search={Route.useSearch()} />;
}
