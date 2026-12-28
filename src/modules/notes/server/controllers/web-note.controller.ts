import { createFileRoute } from "@tanstack/react-router";
import { noteEndpoints } from "~/modules/notes/contracts/http/note-endpoints";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";
import { requireWebUser } from "~/server/shared/http/utils/web-user";

export const Route = createFileRoute("/api/v1/web/notes/$noteId")({
  server: {
    handlers: {
      GET: handle(noteEndpoints.get, async ({ params, context }) => {
        const note = await getServer().services.notes.getNoteById(
          requireWebUser(context).id,
          params.noteId,
        );
        return { note: note.toJSON() };
      }),
      PATCH: handle(noteEndpoints.update, async ({ params, body, context }) => {
        const note = await getServer().services.notes.updateNote({
          ...body,
          idUser: requireWebUser(context).id,
          id: params.noteId,
        });
        return { note: note.toJSON() };
      }),
      DELETE: handle(noteEndpoints.delete, async ({ params, context }) => {
        await getServer().services.notes.deleteNote(
          requireWebUser(context).id,
          params.noteId,
        );
      }),
    },
  },
});
