import type { TodoDueFilter } from "./todo-due-filter";
import type { TodoStatus } from "./todo-status";

export type TodoFiltersDTO = {
  search?: string;
  dueDate?: Date;
  due?: TodoDueFilter;
  status?: TodoStatus;
};

export type CreateTodoDTO = {
  idUser: string;
  idSourceMessage?: string;
  name: string;
  description?: string;
  dueDate?: Date;
  status?: TodoStatus;
};

export type UpdateTodoDTO = {
  idUser: string;
  id: string;
  name?: string;
  description?: string;
  dueDate?: Date | null;
  status?: TodoStatus;
};
