import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import {
  KanbanTagItemResponseDTO,
  UpdateKanbanTagRequestDTO,
} from "~/contracts/http/kanban/kanban";
import { toKanbanTagResponse } from "~/contracts/http/kanban/kanban-mapper";
import { getServer } from "~/server/production";
import { Http } from "~/server/shared/http/utils/http";
import { parseJsonRequest } from "~/server/shared/http/utils/json-request";

export const Route = createFileRoute("/api/v1/web/kanban/tags/$tagId")({
  server: {
    handlers: {
      async PATCH({ request, context, params }) {
        const kanbanService = getServer().services.kanban;
        const tagId = z.string().uuid().parse(params.tagId);
        const body = UpdateKanbanTagRequestDTO.parse(
          await parseJsonRequest(request),
        );
        const tag = await kanbanService.updateTag({
          idUser: context.webAuth.userId,
          id: tagId,
          name: body.name,
          color: body.color,
        });
        return Http.json(
          KanbanTagItemResponseDTO.parse({
            tag: toKanbanTagResponse(tag),
          }),
        );
      },
      async DELETE({ context, params }) {
        const kanbanService = getServer().services.kanban;
        const tagId = z.string().uuid().parse(params.tagId);
        await kanbanService.deleteTag(context.webAuth.userId, tagId);
        return Http.ok();
      },
    },
  },
});
