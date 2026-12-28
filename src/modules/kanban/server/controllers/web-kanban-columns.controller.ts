import { createFileRoute } from "@tanstack/react-router";
import { kanbanEndpoints } from "~/modules/kanban/contracts/http/kanban-endpoints";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";

export const Route = createFileRoute("/api/v1/web/kanban/columns")({
  server: {
    handlers: {
      POST: handle(kanbanEndpoints.createColumn, async ({ body, context }) => {
        const column = await getServer().services.kanban.createColumn(
          context.webAuth.userId,
          body.name,
        );
        return { column: column.toJSON() };
      }),
    },
  },
});
