import { describe, expect, test, vi } from "vitest";
import { create } from "zustand";
import type { apiNoteRepository } from "~/client/modules/notes/app/repositories/ApiNoteRepository";
import {
  createNoteService,
  type NoteService,
} from "~/client/modules/notes/app/services/NoteService";
import { container } from "~/client/shared/container";
import type {
  NoteDTO,
  NoteSummaryResponseDTO,
} from "~/contracts/http/notes/note";
import { NOTE_EXCERPT_LENGTH } from "~/domain/notes/note";
import { createDeferred } from "~/tests/support/create-deferred";

const firstNote: NoteDTO = {
  id: "first",
  name: "First",
  markdown: "First text",
  createdAt: "2026-07-01T00:00:00.000Z",
  updatedAt: "2026-07-01T00:00:00.000Z",
};
const secondNote: NoteDTO = { ...firstNote, id: "second", name: "Second" };
const firstSummary = toSummary(firstNote);
const secondSummary = toSummary(secondNote);

function toSummary({ markdown, ...note }: NoteDTO): NoteSummaryResponseDTO {
  return { ...note, excerpt: markdown };
}

function createService() {
  return {
    listNotes: vi.fn<typeof apiNoteRepository.listNotes>(async () => []),
    getNote: vi.fn<typeof apiNoteRepository.getNote>(async () => firstNote),
    createNote: vi.fn<typeof apiNoteRepository.createNote>(
      async () => firstNote,
    ),
    updateNote: vi.fn<typeof apiNoteRepository.updateNote>(
      async () => firstNote,
    ),
    deleteNote: vi.fn<typeof apiNoteRepository.deleteNote>(async () => {}),
    refineNote: vi.fn<typeof apiNoteRepository.refineNote>(
      async () => "Refined",
    ),
  };
}

describe("noteSlice", () => {
  test("keeps the newest search and ignores an older failed request", async () => {
    const pending = createDeferred<NoteSummaryResponseDTO[]>();
    const service = createService();
    service.listNotes
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce([secondSummary]);
    container.register("NoteRepository", service);
    const store = create<NoteService>()(createNoteService);
    const first = store.getState().bootstrapNotes("first");
    await store.getState().bootstrapNotes("second");
    pending.reject(new Error("Old request failed"));
    await first;
    expect(store.getState().notes).toEqual([secondSummary]);
    expect(store.getState().noteError).toBeUndefined();
    expect(store.getState().isNoteBootstrapping).toBe(false);
  });

  test("does not finish loading when an older search resolves first", async () => {
    const first = createDeferred<NoteSummaryResponseDTO[]>();
    const second = createDeferred<NoteSummaryResponseDTO[]>();
    const service = createService();
    service.listNotes
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    container.register("NoteRepository", service);
    const store = create<NoteService>()(createNoteService);
    const firstLoad = store.getState().bootstrapNotes("first");
    const secondLoad = store.getState().bootstrapNotes("second");
    first.resolve([firstSummary]);
    await firstLoad;
    expect(store.getState().isNoteBootstrapping).toBe(true);
    expect(store.getState().notes).toEqual([]);
    second.resolve([secondSummary]);
    await secondLoad;
    expect(store.getState().notes).toEqual([secondSummary]);
  });

  test("ignores a detail response after selecting another note", async () => {
    const pending = createDeferred<NoteDTO>();
    const service = createService();
    service.getNote.mockReturnValueOnce(pending.promise);
    container.register("NoteRepository", service);
    const store = create<NoteService>()(createNoteService);
    service.getNote.mockResolvedValueOnce(secondNote);
    store.setState({ notes: [secondSummary], selectedNote: secondNote });
    const firstLoad = store.getState().loadNote(firstNote.id);
    expect(store.getState().selectedNote).toBeUndefined();
    await store.getState().loadNote(secondNote.id);
    pending.resolve(firstNote);
    await firstLoad;
    expect(store.getState().selectedNote).toEqual(secondNote);
  });

  test("opens a listed note with its complete text and lists only an excerpt", async () => {
    const markdown = "x".repeat(NOTE_EXCERPT_LENGTH * 2);
    const service = createService();
    service.getNote.mockResolvedValueOnce({ ...firstNote, markdown });
    service.updateNote.mockResolvedValueOnce({ ...firstNote, markdown });
    container.register("NoteRepository", service);
    const store = create<NoteService>()(createNoteService);
    store.setState({ notes: [firstSummary] });
    await store.getState().loadNote(firstNote.id);
    expect(store.getState().selectedNote?.markdown).toBe(markdown);
    await store.getState().updateNote(firstNote.id, { markdown });
    expect(store.getState().notes).toEqual([
      { ...firstSummary, excerpt: markdown.slice(0, NOTE_EXCERPT_LENGTH) },
    ]);
  });

  test("asks once for a note tapped in the list and opened before it arrives", async () => {
    const detail = createDeferred<NoteDTO>();
    const service = createService();
    service.getNote.mockReturnValueOnce(detail.promise);
    container.register("NoteRepository", service);
    const store = create<NoteService>()(createNoteService);
    const tapped = store.getState().openNote(firstNote.id);
    const opened = store.getState().loadNote(firstNote.id);
    detail.resolve(firstNote);
    expect(await Promise.all([tapped, opened])).toEqual([firstNote, firstNote]);
    expect(service.getNote).toHaveBeenCalledTimes(1);
    expect(store.getState().selectedNote).toEqual(firstNote);
  });

  test("asks for the current text on every tap, even when an older copy was never shown", async () => {
    const changedNote = { ...firstNote, markdown: "First text from WhatsApp" };
    const service = createService();
    service.getNote
      .mockResolvedValueOnce(firstNote)
      .mockResolvedValueOnce(changedNote);
    container.register("NoteRepository", service);
    const store = create<NoteService>()(createNoteService);
    await store.getState().openNote(firstNote.id);
    await store.getState().openNote(firstNote.id);
    expect(await store.getState().loadNote(firstNote.id)).toEqual(changedNote);
    expect(service.getNote).toHaveBeenCalledTimes(2);
    expect(store.getState().selectedNote).toEqual(changedNote);
  });

  test("asks again for a note whose load failed or was closed", async () => {
    const closed = createDeferred<NoteDTO>();
    const service = createService();
    service.getNote
      .mockRejectedValueOnce(new Error("Offline"))
      .mockReturnValueOnce(closed.promise)
      .mockResolvedValueOnce(firstNote);
    container.register("NoteRepository", service);
    const store = create<NoteService>()(createNoteService);
    await store.getState().loadNote(firstNote.id);
    expect(store.getState().noteError).toBe("loading");
    const closing = store.getState().loadNote(firstNote.id);
    store.getState().closeNote();
    const reopened = store.getState().loadNote(firstNote.id);
    closed.resolve({ ...firstNote, markdown: "Old text" });
    expect(await closing).toBeUndefined();
    expect(await reopened).toEqual(firstNote);
    expect(service.getNote).toHaveBeenCalledTimes(3);
    expect(store.getState().selectedNote).toEqual(firstNote);
  });

  test("forgets a failed note load when the note closes", async () => {
    const service = createService();
    service.getNote.mockRejectedValue(new Error("Offline"));
    container.register("NoteRepository", service);
    const store = create<NoteService>()(createNoteService);
    await store.getState().bootstrapNotes();
    await store.getState().loadNote(firstNote.id);
    expect(store.getState().noteError).toBe("loading");
    store.getState().closeNote();
    expect(store.getState().noteError).toBeUndefined();
  });

  test.each(["list-first", "detail-first"] as const)(
    "keeps a failed list load visible when the note closes: %s",
    async (order) => {
      const service = createService();
      service.listNotes.mockRejectedValue(new Error("Offline"));
      service.getNote.mockRejectedValue(new Error("Offline"));
      container.register("NoteRepository", service);
      const store = create<NoteService>()(createNoteService);
      if (order === "list-first") await store.getState().bootstrapNotes();
      await store.getState().loadNote(firstNote.id);
      if (order === "detail-first") await store.getState().bootstrapNotes();
      store.getState().closeNote();
      expect(store.getState().noteError).toBe("loading");
    },
  );

  test("opens a note just created without asking for it again", async () => {
    const service = createService();
    container.register("NoteRepository", service);
    const store = create<NoteService>()(createNoteService);
    await store.getState().createNote("First");
    expect(await store.getState().loadNote(firstNote.id)).toEqual(firstNote);
    expect(service.getNote).not.toHaveBeenCalled();
  });

  test("preserves another selected note when saving or deleting completes", async () => {
    const pending = createDeferred<NoteDTO>();
    const service = createService();
    service.updateNote.mockReturnValueOnce(pending.promise);
    container.register("NoteRepository", service);
    const store = create<NoteService>()(createNoteService);
    store.setState({
      notes: [firstSummary, secondSummary],
      selectedNote: firstNote,
    });
    service.getNote.mockResolvedValueOnce(secondNote);
    const saving = store
      .getState()
      .updateNote(firstNote.id, { name: "Updated" });
    await store.getState().loadNote(secondNote.id);
    pending.resolve({ ...firstNote, name: "Updated" });
    await saving;
    expect(store.getState().selectedNote).toEqual(secondNote);
    expect(await store.getState().deleteNote(firstNote.id)).toBe(true);
    expect(store.getState().selectedNote).toEqual(secondNote);
  });
  test("a list begun before or during a create cannot hide the created note", async () => {
    const oldList = createDeferred<NoteSummaryResponseDTO[]>();
    const duringList = createDeferred<NoteSummaryResponseDTO[]>();
    const mutation = createDeferred<NoteDTO>();
    const service = createService();
    service.listNotes
      .mockReturnValueOnce(oldList.promise)
      .mockReturnValueOnce(duringList.promise)
      .mockResolvedValueOnce([firstSummary]);
    service.createNote.mockReturnValueOnce(mutation.promise);
    container.register("NoteRepository", service);
    const store = create<NoteService>()(createNoteService);
    const first = store.getState().bootstrapNotes();
    const creating = store.getState().createNote("First");
    const second = store.getState().bootstrapNotes();
    mutation.resolve(firstNote);
    await creating;
    oldList.resolve([]);
    duringList.resolve([]);
    await Promise.all([first, second]);
    expect(store.getState().notes).toEqual([firstSummary]);
    expect(store.getState().isNoteBootstrapping).toBe(false);
  });

  test("reset ignores pending mutations and their cleanup in a new lifecycle", async () => {
    const oldMutation = createDeferred<NoteDTO>();
    const newMutation = createDeferred<NoteDTO>();
    const service = createService();
    service.createNote
      .mockReturnValueOnce(oldMutation.promise)
      .mockReturnValueOnce(newMutation.promise);
    container.register("NoteRepository", service);
    const store = create<NoteService>()(createNoteService);
    const old = store.getState().createNote("First");
    store.getState().resetNotes();
    const current = store.getState().createNote("Second");
    oldMutation.resolve(firstNote);
    expect(await old).toBeUndefined();
    expect(store.getState().notes).toEqual([]);
    expect(store.getState().isNoteSubmitting).toBe(true);
    newMutation.resolve(secondNote);
    await current;
    expect(store.getState().notes).toEqual([secondSummary]);
  });

  test("closing a detail invalidates its load and AI draft", async () => {
    const detail = createDeferred<NoteDTO>();
    const draft = createDeferred<string>();
    const service = createService();
    service.getNote.mockReturnValueOnce(detail.promise);
    service.refineNote.mockReturnValueOnce(draft.promise);
    container.register("NoteRepository", service);
    const store = create<NoteService>()(createNoteService);
    const loading = store.getState().loadNote("first");
    const refining = store.getState().refineNote("Draft", "Revise");
    store.getState().closeNote();
    detail.resolve(firstNote);
    draft.resolve("Old revision");
    expect(await loading).toBeUndefined();
    expect(await refining).toBeUndefined();
    expect(store.getState().selectedNote).toBeUndefined();
    expect(store.getState().isNoteRefining).toBe(false);
  });
});

describe("Note list and write ordering", () => {
  test.each(["list-first", "write-first", "write-failed"] as const)(
    "retains existing records when the initial load overlaps a create: %s",
    async (order) => {
      const list = createDeferred<NoteSummaryResponseDTO[]>();
      const write = createDeferred<NoteDTO>();
      const service = createService();
      service.listNotes
        .mockReturnValueOnce(list.promise)
        .mockResolvedValue([firstSummary, secondSummary]);
      service.createNote.mockReturnValueOnce(write.promise);
      container.register("NoteRepository", service);
      const store = create<NoteService>()(createNoteService);
      const loading = store.getState().bootstrapNotes();
      const creating = store.getState().createNote("First");
      expect(store.getState().isNoteBootstrapping).toBe(true);
      if (order === "list-first") {
        list.resolve([secondSummary]);
        await loading;
      }
      if (order === "write-failed") write.reject(new Error("Write failed"));
      else write.resolve(firstNote);
      await creating;
      if (order !== "list-first") {
        list.resolve([secondSummary]);
        await loading;
      }
      if (order === "write-failed") {
        expect(store.getState().notes).toEqual([secondSummary]);
        expect(store.getState().noteError).toBe("saving");
      } else
        expect(store.getState().notes).toEqual([firstSummary, secondSummary]);
      expect(store.getState().isNoteBootstrapping).toBe(false);
      expect(store.getState().isNoteSubmitting).toBe(false);
    },
  );

  test("refreshes the current search after an earlier create without opening its detail", async () => {
    const write = createDeferred<NoteDTO>();
    const service = createService();
    service.createNote.mockReturnValueOnce(write.promise);
    service.listNotes.mockResolvedValue([secondSummary]);
    container.register("NoteRepository", service);
    const store = create<NoteService>()(createNoteService);
    const creating = store.getState().createNote("First");
    await store.getState().bootstrapNotes("Second");
    write.resolve(firstNote);
    expect(await creating).toBeUndefined();
    expect(store.getState().notes).toEqual([secondSummary]);
    expect(service.listNotes).toHaveBeenLastCalledWith("Second");
    expect(store.getState().selectedNote).toBeUndefined();
  });

  test("keeps the last notes on screen while they are fetched again and after a failure", async () => {
    const again = createDeferred<NoteSummaryResponseDTO[]>();
    const service = createService();
    service.listNotes
      .mockResolvedValueOnce([firstSummary])
      .mockReturnValueOnce(again.promise)
      .mockResolvedValueOnce([secondSummary]);
    container.register("NoteRepository", service);
    const store = create<NoteService>()(createNoteService);
    await store.getState().bootstrapNotes();
    const refresh = store.getState().bootstrapNotes();
    expect(store.getState().notes).toEqual([firstSummary]);
    again.reject(new Error("Offline"));
    await refresh;
    expect(store.getState().notes).toEqual([firstSummary]);
    expect(store.getState().noteError).toBe("loading");
    await store.getState().bootstrapNotes();
    expect(store.getState().notes).toEqual([secondSummary]);
  });

  test("saves a second note while the list is still being fetched again", async () => {
    const list = createDeferred<NoteSummaryResponseDTO[]>();
    const saved = [
      { ...firstNote, markdown: "New" },
      { ...secondNote, markdown: "New" },
    ];
    const service = createService();
    service.listNotes
      .mockReturnValueOnce(list.promise)
      .mockResolvedValue(saved.map(toSummary));
    service.updateNote
      .mockResolvedValueOnce(saved[0])
      .mockResolvedValueOnce(saved[1]);
    container.register("NoteRepository", service);
    const store = create<NoteService>()(createNoteService);
    store.setState({ notes: [firstSummary, secondSummary] });
    const refresh = store.getState().bootstrapNotes();

    await store.getState().updateNote(firstNote.id, { markdown: "New" });
    expect(store.getState().notes).toEqual([
      toSummary(saved[0]),
      secondSummary,
    ]);
    expect(store.getState().isNoteSubmitting).toBe(false);
    await store.getState().updateNote(secondNote.id, { markdown: "New" });
    expect(store.getState().notes).toEqual(saved.map(toSummary));

    list.resolve([firstSummary, secondSummary]);
    await refresh;
    expect(store.getState().notes).toEqual(saved.map(toSummary));
    expect(service.listNotes).toHaveBeenCalledTimes(2);
  });

  test("drops the last notes as soon as the search changes", async () => {
    const pending = createDeferred<NoteSummaryResponseDTO[]>();
    const service = createService();
    service.listNotes
      .mockResolvedValueOnce([firstSummary])
      .mockReturnValueOnce(pending.promise);
    container.register("NoteRepository", service);
    const store = create<NoteService>()(createNoteService);
    await store.getState().bootstrapNotes("first");
    const refresh = store.getState().bootstrapNotes("second");
    expect(store.getState().notes).toEqual([]);
    pending.resolve([secondSummary]);
    await refresh;
    expect(store.getState().notes).toEqual([secondSummary]);
  });

  test("fetches a note alone before editing when the last list refresh failed", async () => {
    const changed = { ...firstNote, markdown: "Changed in WhatsApp" };
    const service = createService();
    service.listNotes
      .mockResolvedValueOnce([firstSummary])
      .mockRejectedValueOnce(new Error("Offline"));
    service.getNote.mockResolvedValue(changed);
    container.register("NoteRepository", service);
    const store = create<NoteService>()(createNoteService);
    await store.getState().bootstrapNotes();
    await store.getState().bootstrapNotes();

    await store.getState().loadNote(firstNote.id);
    expect(store.getState().selectedNote).toEqual(changed);
  });

  test("does not redraw the notes when fetching them again brings the same data", async () => {
    const service = createService();
    service.listNotes.mockImplementation(async () => [{ ...firstSummary }]);
    container.register("NoteRepository", service);
    const store = create<NoteService>()(createNoteService);
    await store.getState().bootstrapNotes();
    const { notes } = store.getState();
    await store.getState().bootstrapNotes();
    expect(store.getState().notes).toBe(notes);
  });
});
