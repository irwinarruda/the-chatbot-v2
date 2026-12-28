import { DemoNow, mockDb } from "~/client/mock/db";
import { NotFoundError } from "~/client/mock/NotFoundError";
import type { INoteRepository } from "~/modules/notes/client/app/repositories/INoteRepository";
import type {
  CreateNoteRequestDTO,
  NoteResponseDTO,
  RefineNoteRequestDTO,
  SaveNoteRequestDTO,
} from "~/modules/notes/contracts/http/note";
import { NOTE_EXCERPT_LENGTH } from "~/modules/notes/domain/note";

export class TestNoteRepository implements INoteRepository {
  async listNotes(search?: string) {
    const query = search?.trim().toLowerCase();
    const notes = mockDb.notes.filter((note) =>
      `${note.name} ${note.markdown}`.toLowerCase().includes(query ?? ""),
    );
    return notes.map(({ markdown, ...note }) => ({
      ...note,
      excerpt: markdown.slice(0, NOTE_EXCERPT_LENGTH),
    }));
  }

  async getNote(id: string) {
    return findNote(id);
  }

  async createNote(dto: CreateNoteRequestDTO) {
    const note: NoteResponseDTO = {
      id: crypto.randomUUID(),
      name: dto.name,
      markdown: dto.markdown ?? "",
      createdAt: DemoNow,
      updatedAt: DemoNow,
    };
    mockDb.notes.unshift(note);
    return note;
  }

  async updateNote(id: string, dto: SaveNoteRequestDTO) {
    const note = findNote(id);
    if (dto.name !== undefined) note.name = dto.name;
    if (dto.markdown !== undefined) note.markdown = dto.markdown;
    note.updatedAt = DemoNow;
    return note;
  }

  async deleteNote(id: string) {
    mockDb.notes = mockDb.notes.filter((note) => note.id !== id);
  }

  async refineNote(dto: RefineNoteRequestDTO) {
    return `${dto.markdown.trim()}\n\n_Refined in demo mode: ${dto.instruction}_\n`;
  }
}

function findNote(id: string): NoteResponseDTO {
  const note = mockDb.notes.find((candidate) => candidate.id === id);
  if (!note) throw new NotFoundError("Note not found");
  return note;
}
