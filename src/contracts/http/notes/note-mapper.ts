import type { Note, NoteSummary } from "~/domain/notes/note";
import {
  NoteResponseDTO,
  type NoteSummaryDTO,
  NoteSummaryResponseDTO,
} from "./note";

export function toNoteResponse(note: Note): NoteResponseDTO {
  return NoteResponseDTO.parse(note.toJSON());
}

export function toNoteSummaryResponse(note: NoteSummary): NoteSummaryDTO {
  return NoteSummaryResponseDTO.parse({
    ...note,
    createdAt: note.createdAt.toISOString(),
    updatedAt: note.updatedAt.toISOString(),
  });
}
