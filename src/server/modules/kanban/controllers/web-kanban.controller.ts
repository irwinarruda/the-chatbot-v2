import { createFileRoute } from "@tanstack/react-router";
import { KanbanBoardItemResponseDTO } from "~/contracts/http/kanban/kanban";
import { toKanbanBoardResponse } from "~/contracts/http/kanban/kanban-mapper";
import { getServer } from "~/server/production";
import { Http } from "~/server/shared/http/utils/http";

export const Route = createFileRoute("/api/v1/web/kanban")({
  server: {
    handlers: {
      async GET({ context }) {
        const kanbanService = getServer().services.kanban;
        const snapshot = await kanbanService.getBoard(
          context.webAuth.userId,
          context.prefs.locale,
        );
        return Http.json(
          KanbanBoardItemResponseDTO.parse({
            board: toKanbanBoardResponse(snapshot),
          }),
        );
      },
    },
  },
});
