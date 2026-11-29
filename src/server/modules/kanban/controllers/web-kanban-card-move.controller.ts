import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import {
  KanbanCardsResponseDTO,
  MoveKanbanCardRequestDTO,
} from "~/contracts/http/kanban/kanban";
import { toKanbanCardResponse } from "~/contracts/http/kanban/kanban-mapper";
import { getServer } from "~/server/production";
import { Http } from "~/server/shared/http/utils/http";
import { parseJsonRequest } from "~/server/shared/http/utils/json-request";

export const Route = createFileRoute("/api/v1/web/kanban/cards/$cardId/move")({
  server: {
    handlers: {
      async PATCH({ request, context, params }) {
        const kanbanService = getServer().services.kanban;
        const cardId = z.string().uuid().parse(params.cardId);
        const body = MoveKanbanCardRequestDTO.parse(
          await parseJsonRequest(request),
        );
        const cards = await kanbanService.moveCard({
          idUser: context.webAuth.userId,
          id: cardId,
          columnId: body.columnId,
          position: body.position,
        });
        return Http.json(
          KanbanCardsResponseDTO.parse({
            cards: cards.map(toKanbanCardResponse),
          }),
        );
      },
    },
  },
});
