import {
  Outlet,
  useNavigate,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import { FileText, Plus, Search, SearchX, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ListEmptyState } from "~/client/shared/components/ListEmptyState";
import { AppShell } from "~/client/shared/components/terminal/AppShell";
import { TerminalPageHeader } from "~/client/shared/components/terminal/TerminalPageHeader";
import {
  Alert,
  AlertAction,
  AlertDescription,
} from "~/client/shared/components/ui/alert";
import { Button } from "~/client/shared/components/ui/button";
import { Input } from "~/client/shared/components/ui/input";
import { clientErrorMessage } from "~/client/shared/error/ApiError";
import { useDebouncedValue } from "~/client/shared/hooks/useDebouncedValue";
import { usePrefs } from "~/client/shared/hooks/usePrefs";
import { getDictionary } from "~/client/shared/i18n/dictionary";
import { useApp } from "~/client/shared/stores/app";
import type { NoteErrorCode } from "~/modules/notes/client/app/services/NoteService";
import { getAvailableNoteName } from "~/modules/notes/client/parsers/NoteName";
import {
  type NotesSearch,
  toNotesSearch,
} from "~/modules/notes/client/parsers/NotesSearch";
import { NoteList } from "./NoteList";

export function NotesScreen({ search }: { search: NotesSearch }) {
  const navigate = useNavigate();
  const router = useRouter();
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const prefs = usePrefs();
  const notes = useApp((state) => state.notes);
  const noteError = useApp((state) => state.noteError);
  const isNoteSubmitting = useApp((state) => state.isNoteSubmitting);
  const bootstrapNotes = useApp((state) => state.bootstrapNotes);
  const createNote = useApp((state) => state.createNote);
  const closeNote = useApp((state) => state.closeNote);
  const clearNoteError = useApp((state) => state.clearNoteError);
  const [queryDraft, setQueryDraft] = useState(search.q ?? "");
  const lastWrittenQueryRef = useRef(search.q ?? "");
  const searchBoxRef = useRef<HTMLInputElement>(null);
  const debouncedQuery = useDebouncedValue(queryDraft.trim(), 250);
  const dictionary = getDictionary(prefs.locale);
  const t = dictionary.notesPage;
  const hasSelectedNote = pathname.startsWith("/notes/");
  const errorMessages: Record<NoteErrorCode, string> = {
    loading: t.errorLoading,
    saving: t.errorSaving,
    deleting: t.errorDeleting,
    refining: t.errorRefining,
  };
  const errorMessage = clientErrorMessage(noteError, errorMessages);

  async function onCreateNote() {
    const note = await createNote(
      getAvailableNoteName(
        t.untitledNote,
        notes.map((item) => item.name),
      ),
      queryDraft.trim() || undefined,
    );
    if (!note) return;
    void navigate({
      to: "/notes/$noteId",
      params: { noteId: note.id },
      search: toNotesSearch(queryDraft.trim()),
    });
  }

  function onSearchClear() {
    setQueryDraft("");
    searchBoxRef.current?.focus();
  }

  useEffect(() => closeNote, [closeNote]);

  useEffect(() => {
    void bootstrapNotes(search.q);
  }, [search.q]);

  useEffect(() => {
    const urlQuery = search.q ?? "";
    if (urlQuery === lastWrittenQueryRef.current) return;
    lastWrittenQueryRef.current = urlQuery;
    setQueryDraft(urlQuery);
  }, [search.q]);

  useEffect(() => {
    if (debouncedQuery === lastWrittenQueryRef.current) return;
    lastWrittenQueryRef.current = debouncedQuery;
    const isLeavingList = router.latestLocation.pathname !== "/notes";
    if (isLeavingList) return;
    void navigate({
      replace: true,
      search: toNotesSearch(debouncedQuery),
      to: "/notes",
    });
  }, [debouncedQuery]);

  return (
    <AppShell
      title={t.windowTitle}
      activePath="/notes"
      dictionary={dictionary}
      showLogout
    >
      {!hasSelectedNote && (
        <TerminalPageHeader
          primaryAction={{
            icon: Plus,
            isDisabled: isNoteSubmitting,
            label: t.createAction,
            onClick: onCreateNote,
          }}
          heading={t.heading}
          subtitle={t.subtitle}
        />
      )}
      {errorMessage && (
        <div className={hasSelectedNote ? "px-4 pt-4 sm:px-6" : undefined}>
          <Alert className="mb-4" variant="destructive">
            <X />
            <AlertDescription>{errorMessage}</AlertDescription>
            <AlertAction>
              <Button
                aria-label={dictionary.common.dismiss}
                onClick={clearNoteError}
                size="icon-sm"
                type="button"
                variant="ghost"
              >
                <X />
              </Button>
            </AlertAction>
          </Alert>
        </div>
      )}
      {hasSelectedNote ? (
        <Outlet />
      ) : (
        <section aria-label={t.listLabel} className="min-h-0 flex-1">
          <div className="mb-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label={t.searchPlaceholder}
                className="min-h-11 pl-8 text-base md:min-h-9 md:text-sm"
                onChange={(event) => setQueryDraft(event.target.value)}
                placeholder={t.searchPlaceholder}
                ref={searchBoxRef}
                type="search"
                value={queryDraft}
              />
            </div>
          </div>
          <NoteList
            emptyState={
              <ListEmptyState
                icon={search.q ? SearchX : FileText}
                title={search.q ? t.emptyState : t.selectState}
                actions={
                  search.q && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={onSearchClear}
                    >
                      <X />
                      {t.clearSearch}
                    </Button>
                  )
                }
              />
            }
            search={toNotesSearch(queryDraft.trim())}
            t={t}
          />
        </section>
      )}
    </AppShell>
  );
}
