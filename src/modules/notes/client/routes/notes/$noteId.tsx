import { createFileRoute } from "@tanstack/react-router";
import { normalizeNotesSearch } from "~/modules/notes/client/parsers/NotesSearch";
import { NoteDetailScreen } from "~/modules/notes/client/screens/NoteDetailScreen";

export const Route = createFileRoute("/notes/$noteId")({
  validateSearch: normalizeNotesSearch,
  component: NoteDetailRoute,
  head: () => ({ meta: [{ title: "Note - The Chatbot" }] }),
});

function NoteDetailRoute() {
  const { noteId } = Route.useParams();
  return (
    <NoteDetailScreen key={noteId} noteId={noteId} search={Route.useSearch()} />
  );
}
