import { createFileRoute } from "@tanstack/react-router";
import { todoEndpoints } from "~/modules/todos/contracts/http/todo-endpoints";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";
import { requireWebUser } from "~/server/shared/http/utils/web-user";
import { calendarDate } from "~/shared/domain/calendar-date";

export const Route = createFileRoute("/api/v1/web/todos/$todoId")({
  server: {
    handlers: {
      GET: handle(todoEndpoints.get, async ({ params, context }) => {
        const todo = await getServer().services.todos.getTodoById(
          requireWebUser(context).id,
          params.todoId,
        );
        return { todo: todo.toJSON() };
      }),
      PATCH: handle(todoEndpoints.update, async ({ params, body, context }) => {
        const todo = await getServer().services.todos.updateTodo({
          ...body,
          idUser: requireWebUser(context).id,
          id: params.todoId,
          dueDate: body.dueDate === null ? null : calendarDate(body.dueDate),
        });
        return { todo: todo.toJSON() };
      }),
      DELETE: handle(todoEndpoints.delete, async ({ params, context }) => {
        await getServer().services.todos.deleteTodo(
          requireWebUser(context).id,
          params.todoId,
        );
      }),
    },
  },
});
