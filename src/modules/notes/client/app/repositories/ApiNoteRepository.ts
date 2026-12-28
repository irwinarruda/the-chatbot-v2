import type { ApiClient } from "~/client/shared/app/gateways/ApiClient";
import type { INoteRepository } from "~/modules/notes/client/app/repositories/INoteRepository";
import type {
  CreateNoteRequestDTO,
  RefineNoteRequestDTO,
  SaveNoteRequestDTO,
} from "~/modules/notes/contracts/http/note";
import { noteEndpoints } from "~/modules/notes/contracts/http/note-endpoints";

export class ApiNoteRepository implements INoteRepository {
  constructor(private readonly client: ApiClient) {}

  async listNotes(search?: string) {
    const { notes } = await this.client.call(noteEndpoints.list, {
      query: { q: search || undefined },
    });
    return notes;
  }

  async getNote(noteId: string) {
    const { note } = await this.client.call(noteEndpoints.get, {
      params: { noteId },
    });
    return note;
  }

  async createNote(body: CreateNoteRequestDTO) {
    const { note } = await this.client.call(noteEndpoints.create, { body });
    return note;
  }

  async updateNote(noteId: string, body: SaveNoteRequestDTO) {
    const { note } = await this.client.call(noteEndpoints.update, {
      params: { noteId },
      body,
    });
    return note;
  }

  async deleteNote(noteId: string) {
    await this.client.call(noteEndpoints.delete, { params: { noteId } });
  }

  async refineNote(body: RefineNoteRequestDTO) {
    const { markdown } = await this.client.call(noteEndpoints.refine, { body });
    return markdown;
  }
}
