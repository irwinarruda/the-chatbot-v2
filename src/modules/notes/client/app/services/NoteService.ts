import { container } from "~/client/shared/container";
import { type ApiError, clientError } from "~/client/shared/error/ApiError";
import type { ServiceCreator } from "~/client/shared/stores/app";
import { keepIfEqual } from "~/client/shared/utils/keepIfEqual";
import type {
  NoteDTO,
  NoteSummaryResponseDTO,
  SaveNoteRequestDTO,
} from "~/modules/notes/contracts/http/note";
import { NOTE_EXCERPT_LENGTH } from "~/modules/notes/domain/note";

export const NoteErrorCode = {
  Loading: "loading",
  Saving: "saving",
  Deleting: "deleting",
  Refining: "refining",
} as const;
export type NoteErrorCode = ValueOf<typeof NoteErrorCode>;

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
    patch: SaveNoteRequestDTO,
  ) => Promise<NoteDTO | undefined>;
  deleteNote: (id: string) => Promise<boolean>;
  refineNote: (
    markdown: string,
    instruction: string,
  ) => Promise<string | undefined>;
  clearNoteError: () => void;
}

const initialState = {
  notes: [],
  selectedNote: undefined,
  isNoteBootstrapping: false,
  isNoteSubmitting: false,
  isNoteRefining: false,
  noteError: undefined,
};

export const createNoteService: ServiceCreator<NoteService> = (set, get) => {
  let generation = 0;
  let view = 0;
  let listRequest = 0;
  let savedChanges = 0;
  let currentSearch: string | undefined;
  let listError: NoteService["noteError"];
  let detailRequest = 0;
  let detailError: NoteService["noteError"];
  let detailTarget: string | undefined;
  let pendingDetail:
    | { id: string; request: number; note: Promise<NoteDTO | undefined> }
    | undefined;
  let refineRequest = 0;
  async function refreshNotes() {
    const request = ++listRequest;
    listError = undefined;
    set({ isNoteBootstrapping: true, noteError: undefined });
    try {
      let notes: NoteSummaryResponseDTO[];
      let includedChanges: number;
      do {
        includedChanges = savedChanges;
        notes = await container.get("INoteRepository").listNotes(currentSearch);
        if (request !== listRequest) return;
      } while (includedChanges !== savedChanges);
      set((state) => ({ notes: keepIfEqual(state.notes, notes) }));
    } catch (error) {
      if (request === listRequest) {
        listError = clientError(error, NoteErrorCode.Loading);
        set({ noteError: listError });
      }
    } finally {
      if (request === listRequest) set({ isNoteBootstrapping: false });
    }
  }
  function reconcileNotes(previousListRequest: number) {
    savedChanges += 1;
    const { isNoteBootstrapping } = get();
    if (isNoteBootstrapping) return true;
    if (listRequest === previousListRequest) return false;
    void refreshNotes();
    return true;
  }
  async function requestDetail(id: string, request: number) {
    try {
      const note = await container.get("INoteRepository").getNote(id);
      if (request !== detailRequest) return undefined;
      set({ selectedNote: note });
      return note;
    } catch (error) {
      if (request === detailRequest) {
        detailError = clientError(error, NoteErrorCode.Loading);
        set({ noteError: detailError, selectedNote: undefined });
      }
      return undefined;
    } finally {
      if (pendingDetail?.request === request) pendingDetail = undefined;
    }
  }
  async function submit<T>(
    errorCode: NoteErrorCode,
    send: () => Promise<T>,
    show: (result: T, isListFetched: boolean) => void,
  ): Promise<T | undefined> {
    const { isNoteSubmitting } = get();
    if (isNoteSubmitting) return undefined;
    const requestGeneration = generation;
    const previousListRequest = listRequest;
    const requestView = view;
    set({ isNoteSubmitting: true, noteError: undefined });
    try {
      const result = await send();
      if (requestGeneration !== generation) return undefined;
      show(result, reconcileNotes(previousListRequest));
      if (requestView !== view) return undefined;
      return result;
    } catch (error) {
      if (requestGeneration !== generation) return undefined;
      set({ noteError: clientError(error, errorCode) });
      return undefined;
    } finally {
      if (requestGeneration === generation) set({ isNoteSubmitting: false });
    }
  }
  function replaceSelectedNote(id: string, note?: NoteDTO) {
    if (detailTarget === id) detailRequest += 1;
    const { selectedNote } = get();
    if (selectedNote?.id === id || detailTarget === id)
      set({ selectedNote: note });
  }
  return {
    ...initialState,
    resetNotes() {
      detailTarget = undefined;
      generation += 1;
      listRequest += 1;
      detailRequest += 1;
      view += 1;
      refineRequest += 1;
      set(initialState);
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
      if (currentSearch !== search) {
        view += 1;
        set({ notes: [] });
      }
      currentSearch = search;
      await refreshNotes();
    },
    async createNote(name, search) {
      const normalizedName = name.trim();
      if (!normalizedName) return undefined;
      const requestView = view;
      return submit(
        NoteErrorCode.Saving,
        () => {
          currentSearch = search;
          return container
            .get("INoteRepository")
            .createNote({ name: normalizedName });
        },
        (note, isListFetched) => {
          const isShown = requestView === view;
          if (isListFetched && !isShown) return;
          if (isShown) {
            detailTarget = note.id;
            replaceSelectedNote(note.id, note);
          }
          set((state) => ({
            notes: [
              toNoteSummary(note),
              ...state.notes.filter((item) => item.id !== note.id),
            ],
          }));
        },
      );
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
      return submit(
        NoteErrorCode.Saving,
        () => container.get("INoteRepository").updateNote(id, patch),
        (note) => {
          replaceSelectedNote(id, note);
          set((state) => ({
            notes: state.notes
              .map((item) => {
                if (item.id === id) return toNoteSummary(note);
                return item;
              })
              .sort((left, right) =>
                right.updatedAt.localeCompare(left.updatedAt),
              ),
          }));
        },
      );
    },
    async deleteNote(id) {
      const isDeleted = await submit(
        NoteErrorCode.Deleting,
        async () => {
          await container.get("INoteRepository").deleteNote(id);
          return true;
        },
        () => {
          replaceSelectedNote(id, undefined);
          set((state) => ({
            notes: state.notes.filter((note) => note.id !== id),
          }));
        },
      );
      return Boolean(isDeleted);
    },
    async refineNote(markdown, instruction) {
      const { isNoteRefining } = get();
      if (!instruction.trim() || isNoteRefining) return undefined;
      const request = ++refineRequest;
      set({ isNoteRefining: true, noteError: undefined });
      try {
        const result = await container
          .get("INoteRepository")
          .refineNote({ markdown, instruction });
        if (request !== refineRequest) return undefined;
        return result;
      } catch (error) {
        if (request !== refineRequest) return undefined;
        set({ noteError: clientError(error, NoteErrorCode.Refining) });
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
