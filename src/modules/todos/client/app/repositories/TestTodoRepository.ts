import { DemoNow, mockDb } from "~/client/mock/db";
import { NotFoundError } from "~/client/mock/NotFoundError";
import type { ITodoRepository } from "~/modules/todos/client/app/repositories/ITodoRepository";
import type { TodoSearch } from "~/modules/todos/client/parsers/TodoSearch";
import type {
  CreateTodoRequestDTO,
  SaveTodoRequestDTO,
  TodoResponseDTO,
} from "~/modules/todos/contracts/http/todo";
import { TodoDueFilter } from "~/modules/todos/domain/todo-due-filter";
import { TodoStatus } from "~/modules/todos/domain/todo-status";
import { calendarDate } from "~/shared/domain/calendar-date";

export class TestTodoRepository implements ITodoRepository {
  async listTodos(filters: TodoSearch = {}) {
    const query = filters.q?.trim().toLowerCase();
    return mockDb.todos.filter((todo) => {
      if (filters.status && filters.status !== "all") {
        if (todo.status !== filters.status) return false;
      }
      if (filters.due === TodoDueFilter.WithDueDate && !todo.dueDate)
        return false;
      if (filters.due === TodoDueFilter.WithoutDueDate && todo.dueDate)
        return false;
      if (filters.dueDate && !todo.dueDate?.startsWith(filters.dueDate)) {
        return false;
      }
      if (!query) return true;
      return `${todo.name} ${todo.description}`.toLowerCase().includes(query);
    });
  }

  async getTodo(id: string) {
    return findTodo(id);
  }

  async createTodo(dto: CreateTodoRequestDTO) {
    const todo: TodoResponseDTO = {
      id: crypto.randomUUID(),
      name: dto.name,
      description: dto.description ?? "",
      dueDate: calendarDate(dto.dueDate)?.toISOString(),
      status: dto.status ?? TodoStatus.Pending,
      createdAt: DemoNow,
      updatedAt: DemoNow,
    };
    mockDb.todos.unshift(todo);
    return todo;
  }

  async updateTodo(id: string, dto: SaveTodoRequestDTO) {
    const todo = findTodo(id);
    if (dto.name !== undefined) todo.name = dto.name;
    if (dto.description !== undefined) todo.description = dto.description;
    if (dto.status !== undefined) todo.status = dto.status;
    if (dto.dueDate !== undefined) {
      todo.dueDate = calendarDate(dto.dueDate ?? undefined)?.toISOString();
    }
    todo.updatedAt = DemoNow;
    return todo;
  }

  async deleteTodo(id: string) {
    mockDb.todos = mockDb.todos.filter((todo) => todo.id !== id);
  }
}

function findTodo(id: string): TodoResponseDTO {
  const todo = mockDb.todos.find((candidate) => candidate.id === id);
  if (!todo) throw new NotFoundError("Todo not found");
  return todo;
}
