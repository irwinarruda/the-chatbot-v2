import { createFileRoute } from "@tanstack/react-router";
import { kanbanEndpoints } from "~/modules/kanban/contracts/http/kanban-endpoints";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";
import { requireWebUser } from "~/server/shared/http/utils/web-user";
import { calendarDate } from "~/shared/domain/calendar-date";

export const Route = createFileRoute("/api/v1/web/kanban/cards/$cardId")({
  server: {
    handlers: {
      PATCH: handle(
        kanbanEndpoints.updateCard,
        async ({ params, body, context }) => {
          const { card, positions } =
            await getServer().services.kanban.updateCard({
              ...body,
              idUser: requireWebUser(context).id,
              id: params.cardId,
              dueDate:
                body.dueDate === null ? null : calendarDate(body.dueDate),
            });
          return { card: card.toJSON(), positions };
        },
      ),
      DELETE: handle(
        kanbanEndpoints.deleteCard,
        async ({ params, context }) => {
          const positions = await getServer().services.kanban.deleteCard(
            requireWebUser(context).id,
            params.cardId,
          );
          return { positions };
        },
      ),
    },
  },
});
