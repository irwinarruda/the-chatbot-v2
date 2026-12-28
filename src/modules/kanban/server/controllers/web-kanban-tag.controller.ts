import { createFileRoute } from "@tanstack/react-router";
import { kanbanEndpoints } from "~/modules/kanban/contracts/http/kanban-endpoints";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";
import { requireWebUser } from "~/server/shared/http/utils/web-user";

export const Route = createFileRoute("/api/v1/web/kanban/tags/$tagId")({
  server: {
    handlers: {
      PATCH: handle(
        kanbanEndpoints.updateTag,
        async ({ params, body, context }) => {
          const tag = await getServer().services.kanban.updateTag({
            ...body,
            idUser: requireWebUser(context).id,
            id: params.tagId,
          });
          return { tag: tag.toJSON() };
        },
      ),
      DELETE: handle(kanbanEndpoints.deleteTag, async ({ params, context }) => {
        await getServer().services.kanban.deleteTag(
          requireWebUser(context).id,
          params.tagId,
        );
      }),
    },
  },
});
