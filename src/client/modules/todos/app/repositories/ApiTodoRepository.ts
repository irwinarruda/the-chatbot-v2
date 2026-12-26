import type { TodoFiltersDTO } from "~/client/modules/todos/app/dtos/TodoFiltersDTO";
import type { TodoRepository } from "~/client/modules/todos/app/repositories/TodoRepository";
import { apiClient } from "~/client/shared/app/gateways/ApiClient";
import {
  type CreateTodoRequestDTO,
  type SaveTodoRequestDTO,
  TodoItemResponseDTO,
  TodoResponseDTO,
  TodosResponseDTO,
} from "~/contracts/http/todos/todo";

const requestTimeoutMs = 15_000;

export function parseTodo(data: unknown): TodoResponseDTO {
  return TodoResponseDTO.parse(data);
}

export const apiTodoRepository: TodoRepository = {
  async listTodos(filters: TodoFiltersDTO = {}): Promise<TodoResponseDTO[]> {
    const params = new URLSearchParams();
    if (filters.q) params.set("q", filters.q);
    if (filters.dueDate) params.set("dueDate", filters.dueDate);
    if (filters.due && filters.due !== "all") params.set("due", filters.due);
    if (filters.status && filters.status !== "all") {
      params.set("status", filters.status);
    }
    const url = `/api/v1/web/todos${params.size ? `?${params}` : ""}`;
    const response = await apiClient.request(url);
    return TodosResponseDTO.parse(await response.json()).todos;
  },

  async getTodo(id: string): Promise<TodoResponseDTO> {
    return withTimeLimit(async (signal) => {
      const response = await apiClient.request(`/api/v1/web/todos/${id}`, {
        signal,
      });
      return TodoItemResponseDTO.parse(await response.json()).todo;
    });
  },

  async createTodo(dto: CreateTodoRequestDTO): Promise<TodoResponseDTO> {
    const response = await apiClient.request("/api/v1/web/todos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dto),
    });
    return TodoItemResponseDTO.parse(await response.json()).todo;
  },

  async updateTodo(
    id: string,
    dto: SaveTodoRequestDTO,
  ): Promise<TodoResponseDTO> {
    const isShort = !dto.description;
    async function save(signal?: AbortSignal) {
      const response = await apiClient.request(`/api/v1/web/todos/${id}`, {
        method: "PATCH",
        keepalive: isShort,
        signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dto),
      });
      return TodoItemResponseDTO.parse(await response.json()).todo;
    }
    return isShort ? withTimeLimit(save) : save();
  },

  async deleteTodo(id: string): Promise<void> {
    await apiClient.request(`/api/v1/web/todos/${id}`, {
      method: "DELETE",
    });
  },
};

async function withTimeLimit<T>(send: (limit: AbortSignal) => Promise<T>) {
  const limit = AbortSignal.timeout(requestTimeoutMs);
  try {
    return await send(limit);
  } catch (error) {
    limit.throwIfAborted();
    throw error;
  }
}
