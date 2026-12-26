import type { StateCreator } from "zustand";
import { container } from "~/client/shared/container";
import { type ApiError, clientError } from "~/client/shared/error/ApiError";
import type {
  NoteDTO,
  NoteSummaryResponseDTO,
} from "~/contracts/http/notes/note";
import { NOTE_EXCERPT_LENGTH } from "~/domain/notes/note";

export type NoteErrorCode = "loading" | "saving" | "deleting" | "refining";

export interface NoteService {
  notes: NoteSummaryResponseDTO[];
  selectedNote?: NoteDTO;
  isNoteBootstrapping: boolean;
  isNoteSubmitting: boolean;
  isNoteRefining: boolean;
  noteError?: NoteErrorCode | ApiError;
  resetNotes: () => void;
  closeNote: () => void;
  bootstrapNotes: (search?: string) => Promise<void>;
  createNote: (name: string, search?: string) => Promise<NoteDTO | undefined>;
  openNote: (id: string) => Promise<NoteDTO | undefined>;
  loadNote: (id: string) => Promise<NoteDTO | undefined>;
  updateNote: (
    id: string,
    patch: { name?: string; markdown?: string },
  ) => Promise<NoteDTO | undefined>;
  deleteNote: (id: string) => Promise<boolean>;
  refineNote: (
    markdown: string,
    instruction: string,
  ) => Promise<string | undefined>;
  clearNoteError: () => void;
}

export const createNoteService: StateCreator<NoteService> = (set, get) => {
  let generation = 0;
  let view = 0;
  let listRequest = 0;
  let currentSearch: string | undefined;
  let listError: NoteService["noteError"];
  let detailRequest = 0;
  let detailError: NoteService["noteError"];
  let detailTarget: string | undefined;
  let pendingDetail:
    | { id: string; request: number; note: Promise<NoteDTO | undefined> }
    | undefined;
  let refineRequest = 0;
  async function reconcileNotes(
    requestGeneration: number,
    previousListRequest: number,
  ) {
    const { isNoteBootstrapping } = get();
    if (!isNoteBootstrapping && listRequest === previousListRequest)
      return false;
    do {
      const { bootstrapNotes } = get();
      await bootstrapNotes(currentSearch);
      const { isNoteBootstrapping } = get();
      if (!isNoteBootstrapping) break;
    } while (requestGeneration === generation);
    return true;
  }
  async function requestDetail(id: string, request: number) {
    try {
      const note = await container.get("NoteRepository").getNote(id);
      if (request !== detailRequest) return undefined;
      set({ selectedNote: note });
      return note;
    } catch (error) {
      if (request === detailRequest) {
        detailError = clientError(error, "loading");
        set({ noteError: detailError, selectedNote: undefined });
      }
      return undefined;
    } finally {
      if (pendingDetail?.request === request) pendingDetail = undefined;
    }
  }
  return {
    notes: [],
    selectedNote: undefined,
    isNoteBootstrapping: false,
    isNoteSubmitting: false,
    isNoteRefining: false,
    noteError: undefined,
    resetNotes() {
      detailTarget = undefined;
      generation += 1;
      listRequest += 1;
      detailRequest += 1;
      view += 1;
      refineRequest += 1;
      set({
        notes: [],
        selectedNote: undefined,
        isNoteBootstrapping: false,
        isNoteSubmitting: false,
        isNoteRefining: false,
        noteError: undefined,
      });
    },
    closeNote() {
      detailTarget = undefined;
      view += 1;
      detailRequest += 1;
      refineRequest += 1;
      let { noteError } = get();
      if (noteError && noteError === detailError) noteError = listError;
      set({ selectedNote: undefined, isNoteRefining: false, noteError });
    },
    async bootstrapNotes(search) {
      if (currentSearch !== search) view += 1;
      currentSearch = search;
      const request = ++listRequest;
      listError = undefined;
      set({ isNoteBootstrapping: true, noteError: undefined });
      try {
        const notes = await container.get("NoteRepository").listNotes(search);
        if (request === listRequest) set({ notes });
      } catch (error) {
        if (request === listRequest) {
          listError = clientError(error, "loading");
          set({ noteError: listError });
        }
      } finally {
        if (request === listRequest) set({ isNoteBootstrapping: false });
      }
    },
    async createNote(name, search) {
      const { isNoteSubmitting } = get();
      const normalizedName = name.trim();
      if (!normalizedName || isNoteSubmitting) return undefined;
      currentSearch = search;
      const requestGeneration = generation;
      const previousListRequest = listRequest;
      const requestView = view;
      set({ isNoteSubmitting: true, noteError: undefined });
      try {
        const note = await container
          .get("NoteRepository")
          .createNote({ name: normalizedName });
        if (requestGeneration !== generation) return undefined;
        const refreshed = await reconcileNotes(
          requestGeneration,
          previousListRequest,
        );
        if (requestGeneration !== generation) return undefined;
        if (requestView === view) {
          detailRequest += 1;
          detailTarget = note.id;
        }
        set((state) => {
          let selectedNote = state.selectedNote;
          if (requestView === view) selectedNote = note;
          let notes = state.notes;
          if (!refreshed)
            notes = [
              toNoteSummary(note),
              ...notes.filter((item) => item.id !== note.id),
            ];
          return { notes, selectedNote };
        });
        if (requestView !== view) return undefined;
        return note;
      } catch (error) {
        if (requestGeneration !== generation) return undefined;
        set({ noteError: clientError(error, "saving") });
        return undefined;
      } finally {
        if (requestGeneration === generation) set({ isNoteSubmitting: false });
      }
    },
    async openNote(id) {
      const { closeNote, loadNote } = get();
      closeNote();
      return loadNote(id);
    },
    async loadNote(id) {
      if (pendingDetail?.id === id && pendingDetail.request === detailRequest)
        return pendingDetail.note;
      detailTarget = id;
      view += 1;
      refineRequest += 1;
      set({ isNoteRefining: false });
      const request = ++detailRequest;
      const { selectedNote } = get();
      if (selectedNote?.id === id) return selectedNote;
      set({ noteError: undefined, selectedNote: undefined });
      const note = requestDetail(id, request);
      pendingDetail = { id, request, note };
      return note;
    },
    async updateNote(id, patch) {
      const { isNoteSubmitting } = get();
      if (isNoteSubmitting) return undefined;
      const requestGeneration = generation;
      const previousListRequest = listRequest;
      const requestView = view;
      set({ isNoteSubmitting: true, noteError: undefined });
      try {
        const note = await container
          .get("NoteRepository")
          .updateNote(id, patch);
        if (requestGeneration !== generation) return undefined;
        const refreshed = await reconcileNotes(
          requestGeneration,
          previousListRequest,
        );
        if (requestGeneration !== generation) return undefined;
        if (detailTarget === id) detailRequest += 1;
        set((state) => {
          let selectedNote = state.selectedNote;
          if (selectedNote?.id === id || detailTarget === id)
            selectedNote = note;
          let notes = state.notes;
          if (!refreshed)
            notes = state.notes
              .map((item) => {
                if (item.id === id) return toNoteSummary(note);
                return item;
              })
              .sort((left, right) =>
                right.updatedAt.localeCompare(left.updatedAt),
              );
          return {
            notes,
            selectedNote,
          };
        });
        if (requestView !== view) return undefined;
        return note;
      } catch (error) {
        if (requestGeneration !== generation) return undefined;
        set({ noteError: clientError(error, "saving") });
        return undefined;
      } finally {
        if (requestGeneration === generation) set({ isNoteSubmitting: false });
      }
    },
    async deleteNote(id) {
      const { isNoteSubmitting } = get();
      if (isNoteSubmitting) return false;
      const requestGeneration = generation;
      const previousListRequest = listRequest;
      const requestView = view;
      set({ isNoteSubmitting: true, noteError: undefined });
      try {
        await container.get("NoteRepository").deleteNote(id);
        if (requestGeneration !== generation) return false;
        const refreshed = await reconcileNotes(
          requestGeneration,
          previousListRequest,
        );
        if (requestGeneration !== generation) return false;
        if (detailTarget === id) detailRequest += 1;
        set((state) => {
          let selectedNote = state.selectedNote;
          if (selectedNote?.id === id || detailTarget === id)
            selectedNote = undefined;
          let notes = state.notes;
          if (!refreshed) notes = state.notes.filter((note) => note.id !== id);
          return {
            notes,
            selectedNote,
          };
        });
        return requestView === view;
      } catch (error) {
        if (requestGeneration !== generation) return false;
        set({ noteError: clientError(error, "deleting") });
        return false;
      } finally {
        if (requestGeneration === generation) set({ isNoteSubmitting: false });
      }
    },
    async refineNote(markdown, instruction) {
      const { isNoteRefining } = get();
      if (!instruction.trim() || isNoteRefining) return undefined;
      const request = ++refineRequest;
      set({ isNoteRefining: true, noteError: undefined });
      try {
        const result = await container
          .get("NoteRepository")
          .refineNote({ markdown, instruction });
        if (request !== refineRequest) return undefined;
        return result;
      } catch (error) {
        if (request !== refineRequest) return undefined;
        set({ noteError: clientError(error, "refining") });
        return undefined;
      } finally {
        if (request === refineRequest) set({ isNoteRefining: false });
      }
    },
    clearNoteError() {
      set({ noteError: undefined });
    },
  };
};

function toNoteSummary({ markdown, ...note }: NoteDTO): NoteSummaryResponseDTO {
  return { ...note, excerpt: markdown.slice(0, NOTE_EXCERPT_LENGTH) };
}
