import { createFileRoute } from "@tanstack/react-router";
import { requireWebAccess } from "~/modules/identity/client/routes/requireWebAccess";
import { normalizeNotesSearch } from "~/modules/notes/client/parsers/NotesSearch";
import { NotesScreen } from "~/modules/notes/client/screens/NotesScreen";

export const Route = createFileRoute("/notes")({
  beforeLoad: requireWebAccess,
  validateSearch: normalizeNotesSearch,
  component: NotesRoute,
  head: () => ({ meta: [{ title: "Notes - The Chatbot" }] }),
});

function NotesRoute() {
  return <NotesScreen search={Route.useSearch()} />;
}
