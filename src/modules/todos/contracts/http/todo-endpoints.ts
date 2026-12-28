import { z } from "zod";
import { defineEndpoint } from "~/shared/contracts/http/endpoint";
import {
  CreateTodoRequestDTO,
  SaveTodoRequestDTO,
  TodoItemResponseDTO,
  TodosQueryDTO,
  TodosResponseDTO,
} from "./todo";

const params = z.object({ todoId: z.uuid() });

export const todoEndpoints = {
  list: defineEndpoint({
    method: "GET",
    path: "/api/v1/web/todos",
    query: TodosQueryDTO,
    result: TodosResponseDTO,
  }),
  create: defineEndpoint({
    method: "POST",
    path: "/api/v1/web/todos",
    body: CreateTodoRequestDTO,
    result: TodoItemResponseDTO,
  }),
  get: defineEndpoint({
    method: "GET",
    path: "/api/v1/web/todos/$todoId",
    params,
    result: TodoItemResponseDTO,
  }),
  update: defineEndpoint({
    method: "PATCH",
    path: "/api/v1/web/todos/$todoId",
    params,
    body: SaveTodoRequestDTO,
    result: TodoItemResponseDTO,
  }),
  delete: defineEndpoint({
    method: "DELETE",
    path: "/api/v1/web/todos/$todoId",
    params,
  }),
};
