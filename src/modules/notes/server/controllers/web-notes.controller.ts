import { createFileRoute } from "@tanstack/react-router";
import { noteEndpoints } from "~/modules/notes/contracts/http/note-endpoints";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";
import { requireWebUser } from "~/server/shared/http/utils/web-user";

export const Route = createFileRoute("/api/v1/web/notes")({
  server: {
    handlers: {
      GET: handle(noteEndpoints.list, async ({ query, context }) => {
        const notes = await getServer().services.notes.listNotes(
          requireWebUser(context).id,
          { search: query.q },
        );
        return {
          notes: notes.map((note) => ({
            ...note,
            createdAt: note.createdAt.toISOString(),
            updatedAt: note.updatedAt.toISOString(),
          })),
        };
      }),
      POST: handle(noteEndpoints.create, async ({ body, context }) => {
        const note = await getServer().services.notes.createNote({
          ...body,
          idUser: requireWebUser(context).id,
        });
        return { note: note.toJSON() };
      }),
    },
  },
});
