import type {
  CreateNoteRequestDTO,
  NoteResponseDTO,
  NoteSummaryResponseDTO,
  RefineNoteRequestDTO,
  SaveNoteRequestDTO,
} from "~/modules/notes/contracts/http/note";

export interface INoteRepository {
  listNotes(search?: string): Promise<NoteSummaryResponseDTO[]>;
  getNote(id: string): Promise<NoteResponseDTO>;
  createNote(dto: CreateNoteRequestDTO): Promise<NoteResponseDTO>;
  updateNote(id: string, dto: SaveNoteRequestDTO): Promise<NoteResponseDTO>;
  deleteNote(id: string): Promise<void>;
  refineNote(dto: RefineNoteRequestDTO): Promise<string>;
}
