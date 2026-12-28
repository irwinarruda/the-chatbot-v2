import { createFileRoute } from "@tanstack/react-router";
import { kanbanEndpoints } from "~/modules/kanban/contracts/http/kanban-endpoints";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";
import { requireWebUser } from "~/server/shared/http/utils/web-user";
import { calendarDate } from "~/shared/domain/calendar-date";

export const Route = createFileRoute("/api/v1/web/kanban/cards")({
  server: {
    handlers: {
      POST: handle(kanbanEndpoints.createCard, async ({ body, context }) => {
        const { card, positions } =
          await getServer().services.kanban.createCard({
            ...body,
            idUser: requireWebUser(context).id,
            dueDate: calendarDate(body.dueDate),
          });
        return { card: card.toJSON(), positions };
      }),
    },
  },
});
