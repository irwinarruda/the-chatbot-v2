import { createFileRoute } from "@tanstack/react-router";
import { kanbanEndpoints } from "~/modules/kanban/contracts/http/kanban-endpoints";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";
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
              idUser: context.webAuth.userId,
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
            context.webAuth.userId,
            params.cardId,
          );
          return { positions };
        },
      ),
    },
  },
});
