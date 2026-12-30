import { container } from "~/client/shared/container";
import { type ApiError, clientError } from "~/client/shared/error/ApiError";
import type {
  AppServices,
  ServiceCreator,
  SetOwn,
} from "~/client/shared/stores/app";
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

export type NoteService = {
  notes: NoteSummaryResponseDTO[];
  selectedNote?: NoteDTO;
  isNoteBootstrapping: boolean;
  isNoteSubmitting: boolean;
  isNoteRefining: boolean;
  noteError?: NoteErrorCode | ApiError;
  resetNotes(): void;
  closeNote(): void;
  bootstrapNotes(search?: string): Promise<void>;
  createNote(name: string, search?: string): Promise<NoteDTO | undefined>;
  openNote(id: string): Promise<NoteDTO | undefined>;
  loadNote(id: string): Promise<NoteDTO | undefined>;
  updateNote(
    id: string,
    patch: SaveNoteRequestDTO,
  ): Promise<NoteDTO | undefined>;
  deleteNote(id: string): Promise<boolean>;
  refineNote(
    markdown: string,
    instruction: string,
  ): Promise<string | undefined>;
  clearNoteError(): void;
};

const initialState = {
  notes: [],
  selectedNote: undefined,
  isNoteBootstrapping: false,
  isNoteSubmitting: false,
  isNoteRefining: false,
  noteError: undefined,
};

type NoteRequests = {
  generation: number;
  view: number;
  list: number;
  detail: number;
  refine: number;
  savedChanges: number;
  search?: string;
  listError?: NoteService["noteError"];
  detailError?: NoteService["noteError"];
  detailTarget?: string;
  pendingDetail?: {
    id: string;
    request: number;
    note: Promise<NoteDTO | undefined>;
  };
};

export const createNoteService: ServiceCreator<NoteService> = (set, get) => {
  const requests: NoteRequests = {
    generation: 0,
    view: 0,
    list: 0,
    detail: 0,
    refine: 0,
    savedChanges: 0,
  };

  return {
    ...initialState,
    resetNotes() {
      requests.detailTarget = undefined;
      requests.generation += 1;
      requests.list += 1;
      requests.detail += 1;
      requests.view += 1;
      requests.refine += 1;
      set(initialState);
    },
    closeNote() {
      requests.detailTarget = undefined;
      requests.view += 1;
      requests.detail += 1;
      requests.refine += 1;
      let { noteError } = get();
      if (noteError && noteError === requests.detailError)
        noteError = requests.listError;
      set({ selectedNote: undefined, isNoteRefining: false, noteError });
    },
    async bootstrapNotes(search) {
      if (requests.search !== search) {
        requests.view += 1;
        set({ notes: [] });
      }
      requests.search = search;
      await _refreshNotes(set, requests);
    },
    async createNote(name, search) {
      const normalizedName = name.trim();
      if (!normalizedName) return undefined;
      const requestView = requests.view;
      return _submit(
        set,
        get,
        requests,
        NoteErrorCode.Saving,
        () => {
          requests.search = search;
          return container
            .get("INoteRepository")
            .createNote({ name: normalizedName });
        },
        (note, isListFetched) => {
          const isShown = requestView === requests.view;
          if (isListFetched && !isShown) return;
          if (isShown) {
            requests.detailTarget = note.id;
            _replaceSelectedNote(set, get, requests, note.id, note);
          }
          set((state) => ({
            notes: [
              _toNoteSummary(note),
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
      if (
        requests.pendingDetail?.id === id &&
        requests.pendingDetail.request === requests.detail
      )
        return requests.pendingDetail.note;
      requests.detailTarget = id;
      requests.view += 1;
      requests.refine += 1;
      set({ isNoteRefining: false });
      const request = ++requests.detail;
      const { selectedNote } = get();
      if (selectedNote?.id === id) return selectedNote;
      set({ noteError: undefined, selectedNote: undefined });
      const note = _requestDetail(set, requests, id, request);
      requests.pendingDetail = { id, request, note };
      return note;
    },
    async updateNote(id, patch) {
      return _submit(
        set,
        get,
        requests,
        NoteErrorCode.Saving,
        () => container.get("INoteRepository").updateNote(id, patch),
        (note) => {
          _replaceSelectedNote(set, get, requests, id, note);
          set((state) => ({
            notes: state.notes
              .map((item) => {
                if (item.id === id) return _toNoteSummary(note);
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
      const isDeleted = await _submit(
        set,
        get,
        requests,
        NoteErrorCode.Deleting,
        async () => {
          await container.get("INoteRepository").deleteNote(id);
          return true;
        },
        () => {
          _replaceSelectedNote(set, get, requests, id, undefined);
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
      const request = ++requests.refine;
      try {
        set({ isNoteRefining: true, noteError: undefined });
        const result = await container
          .get("INoteRepository")
          .refineNote({ markdown, instruction });
        if (request !== requests.refine) return undefined;
        return result;
      } catch (error) {
        if (request !== requests.refine) return undefined;
        set({ noteError: clientError(error, NoteErrorCode.Refining) });
        return undefined;
      } finally {
        if (request === requests.refine) set({ isNoteRefining: false });
      }
    },
    clearNoteError() {
      set({ noteError: undefined });
    },
  };
};

async function _submit<T>(
  set: SetOwn<NoteService>,
  get: () => AppServices,
  requests: NoteRequests,
  errorCode: NoteErrorCode,
  send: () => Promise<T>,
  show: (result: T, isListFetched: boolean) => void,
): Promise<T | undefined> {
  const { isNoteSubmitting } = get();
  if (isNoteSubmitting) return undefined;
  const requestGeneration = requests.generation;
  const previousListRequest = requests.list;
  const requestView = requests.view;
  try {
    set({ isNoteSubmitting: true, noteError: undefined });
    const result = await send();
    if (requestGeneration !== requests.generation) return undefined;
    show(result, _reconcileNotes(set, get, requests, previousListRequest));
    if (requestView !== requests.view) return undefined;
    return result;
  } catch (error) {
    if (requestGeneration !== requests.generation) return undefined;
    set({ noteError: clientError(error, errorCode) });
    return undefined;
  } finally {
    if (requestGeneration === requests.generation)
      set({ isNoteSubmitting: false });
  }
}

async function _refreshNotes(set: SetOwn<NoteService>, requests: NoteRequests) {
  const request = ++requests.list;
  requests.listError = undefined;
  try {
    set({ isNoteBootstrapping: true, noteError: undefined });
    let notes: NoteSummaryResponseDTO[];
    let includedChanges: number;
    do {
      includedChanges = requests.savedChanges;
      notes = await container.get("INoteRepository").listNotes(requests.search);
      if (request !== requests.list) return;
    } while (includedChanges !== requests.savedChanges);
    set((state) => ({ notes: keepIfEqual(state.notes, notes) }));
  } catch (error) {
    if (request === requests.list) {
      requests.listError = clientError(error, NoteErrorCode.Loading);
      set({ noteError: requests.listError });
    }
  } finally {
    if (request === requests.list) set({ isNoteBootstrapping: false });
  }
}

function _reconcileNotes(
  set: SetOwn<NoteService>,
  get: () => AppServices,
  requests: NoteRequests,
  previousListRequest: number,
) {
  requests.savedChanges += 1;
  const { isNoteBootstrapping } = get();
  if (isNoteBootstrapping) return true;
  if (requests.list === previousListRequest) return false;
  void _refreshNotes(set, requests);
  return true;
}

async function _requestDetail(
  set: SetOwn<NoteService>,
  requests: NoteRequests,
  id: string,
  request: number,
) {
  try {
    const note = await container.get("INoteRepository").getNote(id);
    if (request !== requests.detail) return undefined;
    set({ selectedNote: note });
    return note;
  } catch (error) {
    if (request === requests.detail) {
      requests.detailError = clientError(error, NoteErrorCode.Loading);
      set({ noteError: requests.detailError, selectedNote: undefined });
    }
    return undefined;
  } finally {
    if (requests.pendingDetail?.request === request)
      requests.pendingDetail = undefined;
  }
}

function _replaceSelectedNote(
  set: SetOwn<NoteService>,
  get: () => AppServices,
  requests: NoteRequests,
  id: string,
  note?: NoteDTO,
) {
  if (requests.detailTarget === id) requests.detail += 1;
  const { selectedNote } = get();
  if (selectedNote?.id === id || requests.detailTarget === id)
    set({ selectedNote: note });
}

function _toNoteSummary({
  markdown,
  ...note
}: NoteDTO): NoteSummaryResponseDTO {
  return { ...note, excerpt: markdown.slice(0, NOTE_EXCERPT_LENGTH) };
}
