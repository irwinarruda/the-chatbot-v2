import { createFileRoute } from "@tanstack/react-router";
import {
  CreateKanbanCardRequestDTO,
  KanbanCardItemResponseDTO,
} from "~/contracts/http/kanban/kanban";
import {
  toKanbanCardResponse,
  toKanbanDueDate,
} from "~/contracts/http/kanban/kanban-mapper";
import { getServer } from "~/server/production";
import { Http } from "~/server/shared/http/utils/http";
import { parseJsonRequest } from "~/server/shared/http/utils/json-request";

export const Route = createFileRoute("/api/v1/web/kanban/cards")({
  server: {
    handlers: {
      async POST({ request, context }) {
        const kanbanService = getServer().services.kanban;
        const body = CreateKanbanCardRequestDTO.parse(
          await parseJsonRequest(request),
        );
        const result = await kanbanService.createCard({
          idUser: context.webAuth.userId,
          columnId: body.columnId,
          title: body.title,
          description: body.description,
          dueDate: body.dueDate ? toKanbanDueDate(body.dueDate) : undefined,
          tagIds: body.tagIds,
          placement: body.placement,
        });
        return Http.json(
          KanbanCardItemResponseDTO.parse({
            card: toKanbanCardResponse(result.card),
            cards: result.cards.map(toKanbanCardResponse),
          }),
        );
      },
    },
  },
});
