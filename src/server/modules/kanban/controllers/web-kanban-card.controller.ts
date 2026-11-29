import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import {
  KanbanCardItemResponseDTO,
  KanbanCardsResponseDTO,
  UpdateKanbanCardRequestDTO,
} from "~/contracts/http/kanban/kanban";
import {
  toKanbanCardResponse,
  toKanbanDueDate,
} from "~/contracts/http/kanban/kanban-mapper";
import type { UpdateKanbanCardDTO } from "~/domain/kanban/kanban-commands";
import { getServer } from "~/server/production";
import { Http } from "~/server/shared/http/utils/http";
import { parseJsonRequest } from "~/server/shared/http/utils/json-request";

export const Route = createFileRoute("/api/v1/web/kanban/cards/$cardId")({
  server: {
    handlers: {
      async PATCH({ request, context, params }) {
        const kanbanService = getServer().services.kanban;
        const cardId = z.string().uuid().parse(params.cardId);
        const body = UpdateKanbanCardRequestDTO.parse(
          await parseJsonRequest(request),
        );
        const patch: UpdateKanbanCardDTO = {
          idUser: context.webAuth.userId,
          id: cardId,
          title: body.title,
          description: body.description,
          columnId: body.columnId,
          tagIds: body.tagIds,
        };
        if ("dueDate" in body) {
          patch.dueDate = body.dueDate ? toKanbanDueDate(body.dueDate) : null;
        }
        const result = await kanbanService.updateCard(patch);
        return Http.json(
          KanbanCardItemResponseDTO.parse({
            card: toKanbanCardResponse(result.card),
            cards: result.cards.map(toKanbanCardResponse),
          }),
        );
      },
      async DELETE({ context, params }) {
        const kanbanService = getServer().services.kanban;
        const cardId = z.string().uuid().parse(params.cardId);
        const cards = await kanbanService.deleteCard(
          context.webAuth.userId,
          cardId,
        );
        return Http.json(
          KanbanCardsResponseDTO.parse({
            cards: cards.map(toKanbanCardResponse),
          }),
        );
      },
    },
  },
});
