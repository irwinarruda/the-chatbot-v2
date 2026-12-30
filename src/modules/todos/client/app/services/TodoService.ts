import { compute } from "~/client/libs/zustand/computed";
import { container } from "~/client/shared/container";
import { ApiError, clientError } from "~/client/shared/error/ApiError";
import type {
  AppServices,
  ServiceCreator,
  SetOwn,
} from "~/client/shared/stores/app";
import { keepIfEqual } from "~/client/shared/utils/keepIfEqual";
import {
  areTodoFiltersEqual,
  type TodoSearch,
} from "~/modules/todos/client/parsers/TodoSearch";
import type {
  TodoDTO,
  TodoStatusDTO,
} from "~/modules/todos/contracts/http/todo";
import { TodoStatus } from "~/modules/todos/domain/todo-status";

export const TodoErrorCode = {
  Loading: "loading",
  Saving: "saving",
  Deleting: "deleting",
} as const;
export type TodoErrorCode = ValueOf<typeof TodoErrorCode>;

export type TodoInput = {
  name: string;
  description: string;
  dueDate?: string | null;
  status: TodoStatusDTO;
};

export type TodoService = {
  todos: TodoDTO[];
  selectedTodo?: TodoDTO;
  hasSelectedTodoError: boolean;
  unsavedTodoStatuses: ReadonlyMap<string, TodoStatusDTO>;
  isTodoBootstrapping: boolean;
  isTodoSubmitting: boolean;
  todoError?: TodoErrorCode | ApiError;
  resetTodos(): void;
  closeTodo(): void;
  hasTodos: boolean;
  pendingTodoCount: number;
  completedTodoCount: number;
  bootstrapTodos(filters?: TodoSearch): Promise<void>;
  createTodo(input: TodoInput): Promise<TodoDTO | undefined>;
  loadTodo(id: string): Promise<TodoDTO | undefined>;
  updateTodo(
    id: string,
    patch: Partial<TodoInput>,
  ): Promise<TodoDTO | undefined>;
  setTodoStatus(id: string, status: TodoStatusDTO): Promise<void>;
  deleteTodo(id: string): Promise<boolean>;
  clearTodoError(): void;
};

type TodoRequests = {
  generation: number;
  view: number;
  list: number;
  detail: number;
  savedChanges: number;
  isListStale: boolean;
  filters?: TodoSearch;
  detailTarget?: string;
  statusSaves: Map<string, Promise<void>>;
};

export const createTodoService: ServiceCreator<TodoService> = (set, get) => {
  const requests: TodoRequests = {
    generation: 0,
    view: 0,
    list: 0,
    detail: 0,
    savedChanges: 0,
    isListStale: false,
    statusSaves: new Map(),
  };

  return {
    todos: [],
    selectedTodo: undefined,
    hasSelectedTodoError: false,
    unsavedTodoStatuses: new Map(),
    isTodoBootstrapping: false,
    isTodoSubmitting: false,
    todoError: undefined,
    ...compute(get, (state) => ({
      hasTodos: state.todos.length > 0,
      pendingTodoCount: state.todos.filter(
        (todo) => todo.status === TodoStatus.Pending,
      ).length,
      completedTodoCount: state.todos.filter(
        (todo) => todo.status === TodoStatus.Completed,
      ).length,
    })),
    resetTodos() {
      requests.detailTarget = undefined;
      requests.filters = undefined;
      requests.generation += 1;
      requests.list += 1;
      requests.detail += 1;
      requests.view += 1;

      set({
        todos: [],
        selectedTodo: undefined,
        hasSelectedTodoError: false,
        isTodoBootstrapping: false,
        isTodoSubmitting: false,
        todoError: undefined,
      });
    },
    closeTodo() {
      requests.detailTarget = undefined;
      requests.view += 1;
      requests.detail += 1;

      set({ selectedTodo: undefined, hasSelectedTodoError: false });
    },
    async bootstrapTodos(filters) {
      if (!areTodoFiltersEqual(requests.filters ?? {}, filters ?? {})) {
        requests.view += 1;
        set({ todos: [] });
      }
      requests.filters = filters;
      const { selectedTodo, loadTodo } = get();
      const refresh = _refreshTodos(set, get, requests);
      if (selectedTodo) void loadTodo(selectedTodo.id);
      await refresh;
    },
    async createTodo(input) {
      const name = input.name.trim();
      if (!name) return undefined;
      const requestView = requests.view;
      return _submit(
        set,
        get,
        requests,
        TodoErrorCode.Saving,
        () =>
          container.get("ITodoRepository").createTodo({
            name,
            description: input.description,
            dueDate: input.dueDate || undefined,
            status: input.status,
          }),
        (todo, isListFetched) => {
          if (isListFetched && requestView !== requests.view) return;
          set((state) => ({
            todos: [todo, ...state.todos.filter((item) => item.id !== todo.id)],
          }));
        },
      );
    },
    async loadTodo(id) {
      requests.detailTarget = id;
      requests.view += 1;
      const request = ++requests.detail;
      const { todos } = get();
      const existing = todos.find((todo) => todo.id === id);
      if (existing && !requests.isListStale) {
        set({ selectedTodo: existing });
        return existing;
      }
      set({
        todoError: undefined,
        selectedTodo: undefined,
        hasSelectedTodoError: false,
      });
      try {
        const todo = _withUnsavedStatus(
          get,
          await container.get("ITodoRepository").getTodo(id),
        );
        if (request !== requests.detail) return undefined;
        set({ selectedTodo: todo });
        return todo;
      } catch (error) {
        if (request === requests.detail) {
          set({
            todoError: clientError(error, TodoErrorCode.Loading),
            selectedTodo: undefined,
            hasSelectedTodoError: true,
          });
        }
        return undefined;
      }
    },
    async updateTodo(id, patch) {
      return _submit(
        set,
        get,
        requests,
        TodoErrorCode.Saving,
        async () => {
          await requests.statusSaves.get(id);
          return container.get("ITodoRepository").updateTodo(id, {
            name: patch.name,
            description: patch.description,
            dueDate: patch.dueDate,
            status: patch.status,
          });
        },
        (todo) => {
          _replaceSelectedTodo(set, get, requests, id, todo);
          set((state) => ({
            todos: state.todos.map((item) => {
              if (item.id === id) return todo;
              return item;
            }),
          }));
        },
      );
    },
    async setTodoStatus(id, status) {
      const { todos, isTodoSubmitting } = get();
      const todo = todos.find((item) => item.id === id);
      if (!todo || isTodoSubmitting) return;
      set((state) => ({
        unsavedTodoStatuses: new Map(state.unsavedTodoStatuses).set(id, status),
        todoError: undefined,
      }));
      set({ todos: todos.map((item) => _withUnsavedStatus(get, item)) });
      if (!requests.statusSaves.has(id))
        requests.statusSaves.set(id, _saveTodoStatus(set, get, requests, todo));
      await requests.statusSaves.get(id);
    },
    async deleteTodo(id) {
      const isDeleted = await _submit(
        set,
        get,
        requests,
        TodoErrorCode.Deleting,
        async () => {
          await requests.statusSaves.get(id);
          await container.get("ITodoRepository").deleteTodo(id);
          return true;
        },
        () => {
          _replaceSelectedTodo(set, get, requests, id, undefined);
          set((state) => ({
            todos: state.todos.filter((todo) => todo.id !== id),
          }));
        },
      );
      return Boolean(isDeleted);
    },
    clearTodoError() {
      set({ todoError: undefined });
    },
  };
};

async function _submit<T>(
  set: SetOwn<TodoService>,
  get: () => AppServices,
  requests: TodoRequests,
  errorCode: TodoErrorCode,
  send: () => Promise<T>,
  show: (result: T, isListFetched: boolean) => void,
): Promise<T | undefined> {
  const { isTodoSubmitting } = get();
  if (isTodoSubmitting) return undefined;
  const requestGeneration = requests.generation;
  const previousListRequest = requests.list;
  const requestView = requests.view;
  try {
    set({ isTodoSubmitting: true, todoError: undefined });
    const result = await send();
    if (requestGeneration !== requests.generation) return undefined;
    show(result, _reconcileTodos(set, get, requests, previousListRequest));
    if (requestView !== requests.view) return undefined;
    return result;
  } catch (error) {
    if (requestGeneration !== requests.generation) return undefined;
    set({ todoError: clientError(error, errorCode) });
    return undefined;
  } finally {
    if (requestGeneration === requests.generation)
      set({ isTodoSubmitting: false });
  }
}

async function _saveTodoStatus(
  set: SetOwn<TodoService>,
  get: () => AppServices,
  requests: TodoRequests,
  todo: TodoDTO,
) {
  const { id } = todo;
  const { unsavedTodoStatuses } = get();
  const previousListRequest = requests.list;
  let savedTodo = todo;
  let failure: unknown;
  let status = unsavedTodoStatuses.get(id);
  while (status) {
    const sentStatus = status;
    try {
      savedTodo = await container
        .get("ITodoRepository")
        .updateTodo(id, { status: sentStatus });
      failure = undefined;
    } catch (error) {
      failure = error;
    }
    if (_isUnconfirmed(failure)) {
      try {
        savedTodo = await container.get("ITodoRepository").getTodo(id);
        if (savedTodo.status === sentStatus) failure = undefined;
      } catch (error) {
        failure = error;
      }
    }
    const { unsavedTodoStatuses } = get();
    status = unsavedTodoStatuses.get(id);
    if (status === sentStatus || _isCancelled(failure)) break;
  }
  requests.statusSaves.delete(id);
  set((state) => {
    const unsavedTodoStatuses = new Map(state.unsavedTodoStatuses);
    unsavedTodoStatuses.delete(id);
    return { unsavedTodoStatuses };
  });
  if (_isCancelled(failure)) return;
  if (failure) {
    const { status } = savedTodo;
    set((state) => {
      let selectedTodo = state.selectedTodo;
      if (selectedTodo?.id === id) selectedTodo = { ...selectedTodo, status };
      let todoError = state.todoError;
      if (requests.filters)
        todoError = clientError(failure, TodoErrorCode.Saving);
      return {
        todos: state.todos.map((item) => {
          if (item.id === id) return { ...item, status };
          return item;
        }),
        selectedTodo,
        todoError,
      };
    });
    return;
  }
  set((state) => ({
    todos: state.todos.map((item) => {
      if (item.id === id) return savedTodo;
      return item;
    }),
  }));
  const { isTodoBootstrapping, todoError } = get();
  if (!requests.filters && !isTodoBootstrapping) return;
  _reconcileTodos(set, get, requests, previousListRequest);
  set({ todoError });
}

async function _refreshTodos(
  set: SetOwn<TodoService>,
  get: () => AppServices,
  requests: TodoRequests,
) {
  const request = ++requests.list;
  requests.isListStale = true;
  try {
    set({
      isTodoBootstrapping: true,
      todoError: undefined,
    });
    let todos: TodoDTO[];
    let includedChanges: number;
    do {
      includedChanges = requests.savedChanges;
      todos = await container
        .get("ITodoRepository")
        .listTodos(requests.filters);
      if (request !== requests.list) return;
    } while (includedChanges !== requests.savedChanges);
    requests.isListStale = false;
    const shownTodos = todos.map((item) => _withUnsavedStatus(get, item));
    set((state) => ({ todos: keepIfEqual(state.todos, shownTodos) }));
  } catch (error) {
    if (request === requests.list)
      set({ todoError: clientError(error, TodoErrorCode.Loading) });
  } finally {
    if (request === requests.list) set({ isTodoBootstrapping: false });
  }
}

function _reconcileTodos(
  set: SetOwn<TodoService>,
  get: () => AppServices,
  requests: TodoRequests,
  previousListRequest: number,
) {
  requests.savedChanges += 1;
  const { isTodoBootstrapping } = get();
  if (isTodoBootstrapping) return true;
  if (requests.list === previousListRequest) return false;
  void _refreshTodos(set, get, requests);
  return true;
}

function _replaceSelectedTodo(
  set: SetOwn<TodoService>,
  get: () => AppServices,
  requests: TodoRequests,
  id: string,
  todo?: TodoDTO,
) {
  if (requests.detailTarget === id) requests.detail += 1;
  const { selectedTodo } = get();
  if (selectedTodo?.id === id || requests.detailTarget === id)
    set({ selectedTodo: todo });
}

function _withUnsavedStatus(get: () => AppServices, todo: TodoDTO): TodoDTO {
  const { unsavedTodoStatuses } = get();
  const status = unsavedTodoStatuses.get(todo.id);
  if (!status) return todo;
  return { ...todo, status };
}

function _isUnconfirmed(error: unknown) {
  return Boolean(error) && !(error instanceof ApiError) && !_isCancelled(error);
}

function _isCancelled(error: unknown) {
  return error instanceof Error && error.name === "AbortError";
}
