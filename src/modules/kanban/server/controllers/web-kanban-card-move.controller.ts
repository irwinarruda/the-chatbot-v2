import { createFileRoute } from "@tanstack/react-router";
import { kanbanEndpoints } from "~/modules/kanban/contracts/http/kanban-endpoints";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";
import { requireWebUser } from "~/server/shared/http/utils/web-user";

export const Route = createFileRoute("/api/v1/web/kanban/cards/$cardId/move")({
  server: {
    handlers: {
      PATCH: handle(
        kanbanEndpoints.moveCard,
        async ({ params, body, context }) => {
          const positions = await getServer().services.kanban.moveCard({
            ...body,
            idUser: requireWebUser(context).id,
            id: params.cardId,
          });
          return { positions };
        },
      ),
    },
  },
});
