import { createFileRoute } from "@tanstack/react-router";
import { kanbanEndpoints } from "~/modules/kanban/contracts/http/kanban-endpoints";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";
import { requireWebUser } from "~/server/shared/http/utils/web-user";

export const Route = createFileRoute("/api/v1/web/kanban/tags")({
  server: {
    handlers: {
      POST: handle(kanbanEndpoints.createTag, async ({ body, context }) => {
        const tag = await getServer().services.kanban.createTag({
          ...body,
          idUser: requireWebUser(context).id,
        });
        return { tag: tag.toJSON() };
      }),
    },
  },
});
