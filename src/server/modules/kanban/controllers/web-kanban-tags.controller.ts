import { createFileRoute } from "@tanstack/react-router";
import {
  CreateKanbanTagRequestDTO,
  KanbanTagItemResponseDTO,
} from "~/contracts/http/kanban/kanban";
import { toKanbanTagResponse } from "~/contracts/http/kanban/kanban-mapper";
import { getServer } from "~/server/production";
import { Http } from "~/server/shared/http/utils/http";
import { parseJsonRequest } from "~/server/shared/http/utils/json-request";

export const Route = createFileRoute("/api/v1/web/kanban/tags")({
  server: {
    handlers: {
      async POST({ request, context }) {
        const kanbanService = getServer().services.kanban;
        const body = CreateKanbanTagRequestDTO.parse(
          await parseJsonRequest(request),
        );
        const tag = await kanbanService.createTag({
          idUser: context.webAuth.userId,
          name: body.name,
          color: body.color,
        });
        return Http.json(
          KanbanTagItemResponseDTO.parse({
            tag: toKanbanTagResponse(tag),
          }),
        );
      },
    },
  },
});
