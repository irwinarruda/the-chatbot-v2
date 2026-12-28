import { createFileRoute } from "@tanstack/react-router";
import { kanbanEndpoints } from "~/modules/kanban/contracts/http/kanban-endpoints";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";

export const Route = createFileRoute("/api/v1/web/kanban/columns/$columnId")({
  server: {
    handlers: {
      PATCH: handle(
        kanbanEndpoints.renameColumn,
        async ({ params, body, context }) => {
          const column = await getServer().services.kanban.renameColumn(
            context.webAuth.userId,
            params.columnId,
            body.name,
          );
          return { column: column.toJSON() };
        },
      ),
      DELETE: handle(
        kanbanEndpoints.deleteColumn,
        async ({ params, context }) => {
          const columns = await getServer().services.kanban.deleteColumn(
            context.webAuth.userId,
            params.columnId,
          );
          return { columns: columns.map((column) => column.toJSON()) };
        },
      ),
    },
  },
});
