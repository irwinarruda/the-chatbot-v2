import type { ToolRouter } from "~/modules/chat/server/services/tool-router.service";
import { appendToNote } from "~/modules/notes/contracts/tools/append-to-note";
import { createNote } from "~/modules/notes/contracts/tools/create-note";
import { deleteNote } from "~/modules/notes/contracts/tools/delete-note";
import { listNotes } from "~/modules/notes/contracts/tools/list-notes";
import { readNote } from "~/modules/notes/contracts/tools/read-note";
import { updateNote } from "~/modules/notes/contracts/tools/update-note";
import type { NoteService } from "~/modules/notes/server/services/note.service";

export function registerNoteTools(tools: ToolRouter, noteService: NoteService) {
  tools.handleForUser(createNote, async (input, user, context) => {
    const note = await noteService.createNote({
      idUser: user.id,
      idSourceMessage: context.idSourceMessage,
      name: input.name,
      markdown: input.markdown,
    });
    return { message: "Note created", note: note.toJSON() };
  });
  tools.handleForUser(listNotes, async (input, user) => {
    const notes = await noteService.listNotes(user.id, {
      search: input.search,
    });
    return {
      count: notes.length,
      notes: notes.map((note) => ({
        id: note.id,
        name: note.name,
        preview: note.excerpt.replace(/\s+/g, " ").trim().slice(0, 180),
        updatedAt: note.updatedAt.toISOString(),
      })),
    };
  });
  tools.handleForUser(readNote, async (input, user) => {
    const note = await noteService.getNoteById(user.id, input.note_id);
    return { note: note.toJSON() };
  });
  tools.handleForUser(appendToNote, async (input, user) => {
    const note = await noteService.appendToNote(
      user.id,
      input.note_id,
      input.markdown,
    );
    return { message: "Note updated", note: note.toJSON() };
  });
  tools.handleForUser(updateNote, async (input, user) => {
    const note = await noteService.updateNote({
      idUser: user.id,
      id: input.note_id,
      name: input.name,
      markdown: input.markdown,
    });
    return { message: "Note updated", note: note.toJSON() };
  });
  tools.handleForUser(deleteNote, async (input, user) => {
    await noteService.deleteNote(user.id, input.note_id);
    return { message: "Note deleted" };
  });
}
