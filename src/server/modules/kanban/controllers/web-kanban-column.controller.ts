import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import {
  KanbanColumnItemResponseDTO,
  KanbanColumnsResponseDTO,
  UpdateKanbanColumnRequestDTO,
} from "~/contracts/http/kanban/kanban";
import { toKanbanColumnResponse } from "~/contracts/http/kanban/kanban-mapper";
import { getServer } from "~/server/production";
import { Http } from "~/server/shared/http/utils/http";
import { parseJsonRequest } from "~/server/shared/http/utils/json-request";

export const Route = createFileRoute("/api/v1/web/kanban/columns/$columnId")({
  server: {
    handlers: {
      async PATCH({ request, context, params }) {
        const kanbanService = getServer().services.kanban;
        const columnId = z.string().uuid().parse(params.columnId);
        const body = UpdateKanbanColumnRequestDTO.parse(
          await parseJsonRequest(request),
        );
        const column = await kanbanService.renameColumn(
          context.webAuth.userId,
          columnId,
          body.name,
        );
        return Http.json(
          KanbanColumnItemResponseDTO.parse({
            column: toKanbanColumnResponse(column),
          }),
        );
      },
      async DELETE({ context, params }) {
        const kanbanService = getServer().services.kanban;
        const columnId = z.string().uuid().parse(params.columnId);
        const columns = await kanbanService.deleteColumn(
          context.webAuth.userId,
          columnId,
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
