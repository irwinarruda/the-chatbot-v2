import { Link } from "@tanstack/react-router";
import { FileText } from "lucide-react";
import type { MouseEvent, ReactNode } from "react";
import { Skeleton } from "~/client/shared/components/ui/skeleton";
import { usePrefs } from "~/client/shared/hooks/usePrefs";
import type { Dictionary } from "~/client/shared/i18n/dictionary";
import { useApp } from "~/client/shared/stores/app";
import type { NotesSearch } from "~/modules/notes/client/parsers/NotesSearch";

const loadingRows = ["first", "second", "third", "fourth"];

function getNoteExcerpt(markdown: string, name: string, emptyLabel: string) {
  const excerpt = markdown
    .split("\n")
    .filter((line) => line.replace(/^#+\s*/, "").trim() !== name.trim())
    .join(" · ")
    .replace(/\[[ xX]\]/g, " ")
    .replace(/[`#>*_[\]()~-]/g, " ")
    .replace(/(\s*·\s*)+/g, " · ")
    .replace(/^\s*·\s*|\s*·\s*$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!excerpt) return emptyLabel;
  return excerpt;
}

export function NoteList({
  emptyState,
  search,
  t,
}: {
  emptyState: ReactNode;
  search: NotesSearch;
  t: Dictionary["notesPage"];
}) {
  const prefs = usePrefs();
  const notes = useApp((state) => state.notes);
  const isLoading = useApp(
    (state) => state.isNoteBootstrapping && state.notes.length === 0,
  );
  const openNote = useApp((state) => state.openNote);

  function onOpenNote(event: MouseEvent, noteId: string) {
    const isOpeningElsewhere =
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    if (!isOpeningElsewhere) void openNote(noteId);
  }

  if (isLoading) {
    return (
      <div aria-busy="true" aria-live="polite" className="space-y-2">
        <span className="sr-only">{t.loading}</span>
        {loadingRows.map((row) => (
          <Skeleton key={row} className="h-16 rounded-lg bg-muted/60" />
        ))}
      </div>
    );
  }
  if (notes.length === 0) return emptyState;

  return (
    <ul className="m-0 list-none divide-y divide-border overflow-hidden rounded-xl border border-border bg-card p-0">
      {notes.map((note) => (
        <li key={note.id}>
          <Link
            className="group flex items-start gap-3 px-4 py-3 outline-none transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            onClick={(event) => onOpenNote(event, note.id)}
            params={{ noteId: note.id }}
            search={search}
            to="/notes/$noteId"
          >
            <FileText className="mt-0.5 size-4 shrink-0 text-muted-foreground group-hover:text-brand-text" />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-3">
                <span className="truncate font-medium text-foreground text-sm">
                  {note.name}
                </span>
                <time
                  className="shrink-0 text-muted-foreground text-xs"
                  dateTime={note.updatedAt}
                >
                  {new Date(note.updatedAt).toLocaleDateString(prefs.locale, {
                    month: "short",
                    day: "numeric",
                  })}
                </time>
              </span>
              <span className="mt-0.5 line-clamp-2 block text-muted-foreground text-sm leading-relaxed">
                {getNoteExcerpt(note.excerpt, note.name, t.emptyNote)}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
