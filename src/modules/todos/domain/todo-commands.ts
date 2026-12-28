import type { TodoDueFilter } from "./todo-due-filter";
import type { TodoStatus } from "./todo-status";

export interface TodoFiltersDTO {
  search?: string;
  dueDate?: Date;
  due?: TodoDueFilter;
  status?: TodoStatus;
}

export interface CreateTodoDTO {
  idUser: string;
  idSourceMessage?: string;
  name: string;
  description?: string;
  dueDate?: Date;
  status?: TodoStatus;
}

export interface UpdateTodoDTO {
  idUser: string;
  id: string;
  name?: string;
  description?: string;
  dueDate?: Date | null;
  status?: TodoStatus;
}
