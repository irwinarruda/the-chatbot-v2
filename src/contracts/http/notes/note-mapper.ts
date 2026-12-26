import type { Note, NoteSummaryDTO } from "~/domain/notes/note";
import { NoteResponseDTO, NoteSummaryResponseDTO } from "./note";

export function toNoteResponse(note: Note): NoteResponseDTO {
  return NoteResponseDTO.parse(note.toJSON());
}

export function toNoteSummaryResponse(
  note: NoteSummaryDTO,
): NoteSummaryResponseDTO {
  return NoteSummaryResponseDTO.parse({
    ...note,
    createdAt: note.createdAt.toISOString(),
    updatedAt: note.updatedAt.toISOString(),
  });
}
