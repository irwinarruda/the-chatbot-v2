import { createFileRoute } from "@tanstack/react-router";
import { todoEndpoints } from "~/modules/todos/contracts/http/todo-endpoints";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";
import { requireWebUser } from "~/server/shared/http/utils/web-user";
import { calendarDate } from "~/shared/domain/calendar-date";

export const Route = createFileRoute("/api/v1/web/todos")({
  server: {
    handlers: {
      GET: handle(todoEndpoints.list, async ({ query, context }) => {
        const todos = await getServer().services.todos.listTodos(
          requireWebUser(context).id,
          {
            search: query.q,
            due: query.due,
            status: query.status,
            dueDate: calendarDate(query.dueDate),
          },
        );
        return { todos: todos.map((todo) => todo.toJSON()) };
      }),
      POST: handle(todoEndpoints.create, async ({ body, context }) => {
        const todo = await getServer().services.todos.createTodo({
          ...body,
          idUser: requireWebUser(context).id,
          dueDate: calendarDate(body.dueDate),
        });
        return { todo: todo.toJSON() };
      }),
    },
  },
});
