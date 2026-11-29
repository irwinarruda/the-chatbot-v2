import { createFileRoute } from "@tanstack/react-router";
import {
  CreateKanbanColumnRequestDTO,
  KanbanColumnItemResponseDTO,
} from "~/contracts/http/kanban/kanban";
import { toKanbanColumnResponse } from "~/contracts/http/kanban/kanban-mapper";
import { getServer } from "~/server/production";
import { Http } from "~/server/shared/http/utils/http";
import { parseJsonRequest } from "~/server/shared/http/utils/json-request";

export const Route = createFileRoute("/api/v1/web/kanban/columns")({
  server: {
    handlers: {
      async POST({ request, context }) {
        const kanbanService = getServer().services.kanban;
        const body = CreateKanbanColumnRequestDTO.parse(
          await parseJsonRequest(request),
        );
        const column = await kanbanService.createColumn(
          context.webAuth.userId,
          body.name,
        );
        return Http.json(
          KanbanColumnItemResponseDTO.parse({
            column: toKanbanColumnResponse(column),
          }),
        );
      },
    },
  },
});
