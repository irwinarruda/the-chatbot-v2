import { createFileRoute } from "@tanstack/react-router";
import { kanbanEndpoints } from "~/modules/kanban/contracts/http/kanban-endpoints";
import { toKanbanBoardResponse } from "~/modules/kanban/contracts/http/kanban-mapper";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";

export const Route = createFileRoute("/api/v1/web/kanban")({
  server: {
    handlers: {
      GET: handle(kanbanEndpoints.getBoard, async ({ context }) => {
        const snapshot = await getServer().services.kanban.getBoard(
          context.webAuth.userId,
          context.prefs.locale,
        );
        return { board: toKanbanBoardResponse(snapshot) };
      }),
    },
  },
});
