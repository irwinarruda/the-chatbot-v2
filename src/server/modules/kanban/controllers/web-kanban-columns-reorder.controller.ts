import { createFileRoute } from "@tanstack/react-router";
import {
  KanbanColumnsResponseDTO,
  ReorderKanbanColumnsRequestDTO,
} from "~/contracts/http/kanban/kanban";
import { toKanbanColumnResponse } from "~/contracts/http/kanban/kanban-mapper";
import { getServer } from "~/server/production";
import { Http } from "~/server/shared/http/utils/http";
import { parseJsonRequest } from "~/server/shared/http/utils/json-request";

export const Route = createFileRoute("/api/v1/web/kanban/columns/reorder")({
  server: {
    handlers: {
      async PATCH({ request, context }) {
        const kanbanService = getServer().services.kanban;
        const body = ReorderKanbanColumnsRequestDTO.parse(
          await parseJsonRequest(request),
        );
        const columns = await kanbanService.reorderColumns(
          context.webAuth.userId,
          body.columnIds,
        );
        return Http.json(
          KanbanColumnsResponseDTO.parse({
            columns: columns.map(toKanbanColumnResponse),
          }),
        );
      },
    },
  },
});
