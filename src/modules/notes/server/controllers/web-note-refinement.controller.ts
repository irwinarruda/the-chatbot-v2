import { createFileRoute } from "@tanstack/react-router";
import { noteEndpoints } from "~/modules/notes/contracts/http/note-endpoints";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";

export const Route = createFileRoute("/api/v1/web/notes/refine")({
  server: {
    handlers: {
      POST: handle(noteEndpoints.refine, async ({ body, context }) => {
        const markdown = await getServer().services.notes.refineMarkdown(
          context.webAuth.userId,
          body.markdown,
          body.instruction,
        );
        return { markdown };
      }),
    },
  },
});
