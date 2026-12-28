import { createFileRoute } from "@tanstack/react-router";
import { noteEndpoints } from "~/modules/notes/contracts/http/note-endpoints";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";
import { requireWebUser } from "~/server/shared/http/utils/web-user";

export const Route = createFileRoute("/api/v1/web/notes/refine")({
  server: {
    handlers: {
      POST: handle(noteEndpoints.refine, async ({ body, context }) => {
        const markdown = await getServer().services.notes.refineMarkdown(
          requireWebUser(context).id,
          body.markdown,
          body.instruction,
        );
        return { markdown };
      }),
    },
  },
});
