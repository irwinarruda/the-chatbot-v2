import type { ToolRouter } from "~/modules/chat/server/services/tool-router.service";
import { createTodos } from "~/modules/todos/contracts/tools/create-todos";
import { deleteTodo } from "~/modules/todos/contracts/tools/delete-todo";
import { listTodos } from "~/modules/todos/contracts/tools/list-todos";
import { updateTodo } from "~/modules/todos/contracts/tools/update-todo";
import type { TodoService } from "~/modules/todos/server/services/todo.service";
import { calendarDate } from "~/shared/domain/calendar-date";

export function registerTodoTools(tools: ToolRouter, todoService: TodoService) {
  tools.handleForUser(createTodos, async (input, user, context) => {
    const created = await todoService.createTodos(
      input.todos.map((todo) => ({
        idUser: user.id,
        idSourceMessage: context.idSourceMessage,
        name: todo.name,
        description: todo.description,
        dueDate: calendarDate(todo.dueDate),
        status: todo.status,
      })),
    );
    return {
      message: "Todos created",
      todos: created.map((todo) => todo.toJSON()),
    };
  });
  tools.handleForUser(listTodos, async (input, user) => {
    const todos = await todoService.listTodos(user.id, {
      status: input.status,
    });
    return { count: todos.length, todos: todos.map((t) => t.toJSON()) };
  });
  tools.handleForUser(updateTodo, async (input, user) => {
    const todo = await todoService.updateTodo({
      idUser: user.id,
      id: input.todo_id,
      name: input.name,
      description: input.description,
      dueDate: input.clear_due_date ? null : calendarDate(input.due_date),
      status: input.status,
    });
    return { message: "Todo updated", todo: todo.toJSON() };
  });
  tools.handleForUser(deleteTodo, async (input, user) => {
    await todoService.deleteTodo(user.id, input.todo_id);
    return { message: "Todo deleted" };
  });
}
