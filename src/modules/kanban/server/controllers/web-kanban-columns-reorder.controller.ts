import { createFileRoute } from "@tanstack/react-router";
import { kanbanEndpoints } from "~/modules/kanban/contracts/http/kanban-endpoints";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";
import { requireWebUser } from "~/server/shared/http/utils/web-user";

export const Route = createFileRoute("/api/v1/web/kanban/columns/reorder")({
  server: {
    handlers: {
      PATCH: handle(
        kanbanEndpoints.reorderColumns,
        async ({ body, context }) => {
          const columns = await getServer().services.kanban.reorderColumns(
            requireWebUser(context).id,
            body.columnIds,
          );
          return { columns: columns.map((column) => column.toJSON()) };
        },
      ),
    },
  },
});
