import type {
  TodoDueFilterDTO,
  TodoStatusDTO,
} from "~/modules/todos/contracts/http/todo";
import { TodoDueFilter } from "~/modules/todos/domain/todo-due-filter";
import { TodoStatus } from "~/modules/todos/domain/todo-status";

export type TodoSearch = {
  q?: string;
  dueDate?: string;
  due?: TodoDueFilterDTO;
  status?: "all" | TodoStatusDTO;
};

export type TodoFilterValues = Required<TodoSearch>;

export const DEFAULT_TODO_STATUS: TodoStatusDTO = TodoStatus.Pending;

export const DEFAULT_TODO_FILTERS: TodoFilterValues = {
  q: "",
  dueDate: "",
  due: "all",
  status: DEFAULT_TODO_STATUS,
};

export function areTodoFiltersEqual(first: TodoSearch, second: TodoSearch) {
  return (
    first.q === second.q &&
    first.dueDate === second.dueDate &&
    first.due === second.due &&
    first.status === second.status
  );
}

export function normalizeTodoSearch(
  search: Record<string, unknown>,
): TodoSearch {
  const due = search.due;
  const status = search.status;
  const dueDate =
    typeof search.dueDate === "string" ? search.dueDate : undefined;
  let dueFilter: TodoSearch["due"] = "all";
  if (due === TodoDueFilter.WithDueDate || due === TodoDueFilter.WithoutDueDate)
    dueFilter = due;
  if (dueDate) dueFilter = TodoDueFilter.WithDueDate;
  return {
    q: typeof search.q === "string" ? search.q : undefined,
    dueDate,
    due: dueFilter,
    status:
      status === TodoStatus.Pending ||
      status === TodoStatus.Completed ||
      status === "all"
        ? status
        : DEFAULT_TODO_STATUS,
  };
}

export function toTodoRouteSearch(search: TodoSearch): TodoSearch {
  return {
    q: search.q === "" ? undefined : search.q,
    dueDate: search.dueDate === "" ? undefined : search.dueDate,
    due: search.due === "all" ? undefined : search.due,
    status: search.status === DEFAULT_TODO_STATUS ? undefined : search.status,
  };
}
