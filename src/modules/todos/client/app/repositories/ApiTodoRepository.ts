import type { ApiClient } from "~/client/shared/app/gateways/ApiClient";
import type { ITodoRepository } from "~/modules/todos/client/app/repositories/ITodoRepository";
import type { TodoSearch } from "~/modules/todos/client/parsers/TodoSearch";
import type {
  CreateTodoRequestDTO,
  SaveTodoRequestDTO,
} from "~/modules/todos/contracts/http/todo";
import { todoEndpoints } from "~/modules/todos/contracts/http/todo-endpoints";

const requestTimeoutMs = 15_000;

export class ApiTodoRepository implements ITodoRepository {
  constructor(private readonly client: ApiClient) {}

  async listTodos({ q, dueDate, due, status }: TodoSearch = {}) {
    const { todos } = await this.client.call(todoEndpoints.list, {
      query: {
        q: q || undefined,
        dueDate: dueDate || undefined,
        due: due === "all" ? undefined : due,
        status: status === "all" ? undefined : status,
      },
    });
    return todos;
  }

  async getTodo(todoId: string) {
    return withTimeLimit(async (signal) => {
      const { todo } = await this.client.call(todoEndpoints.get, {
        params: { todoId },
        signal,
      });
      return todo;
    });
  }

  async createTodo(body: CreateTodoRequestDTO) {
    const { todo } = await this.client.call(todoEndpoints.create, { body });
    return todo;
  }

  async updateTodo(todoId: string, body: SaveTodoRequestDTO) {
    const isShort = !body.description;
    const save = async (signal?: AbortSignal) => {
      const { todo } = await this.client.call(todoEndpoints.update, {
        params: { todoId },
        body,
        keepalive: isShort,
        signal,
      });
      return todo;
    };
    return isShort ? withTimeLimit(save) : save();
  }

  async deleteTodo(todoId: string) {
    await this.client.call(todoEndpoints.delete, { params: { todoId } });
  }
}

async function withTimeLimit<T>(send: (limit: AbortSignal) => Promise<T>) {
  const limit = AbortSignal.timeout(requestTimeoutMs);
  try {
    return await send(limit);
  } catch (error) {
    limit.throwIfAborted();
    throw error;
  }
}
