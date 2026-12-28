import { compute } from "~/client/libs/zustand/computed";
import { container } from "~/client/shared/container";
import { ApiError, clientError } from "~/client/shared/error/ApiError";
import type { ServiceCreator } from "~/client/shared/stores/app";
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

export interface TodoInput {
  name: string;
  description: string;
  dueDate?: string | null;
  status: TodoStatusDTO;
}

export interface TodoService {
  todos: TodoDTO[];
  selectedTodo?: TodoDTO;
  hasSelectedTodoError: boolean;
  unsavedTodoStatuses: ReadonlyMap<string, TodoStatusDTO>;
  isTodoBootstrapping: boolean;
  isTodoSubmitting: boolean;
  todoError?: TodoErrorCode | ApiError;
  resetTodos: () => void;
  closeTodo: () => void;
  hasTodos: boolean;
  pendingTodoCount: number;
  completedTodoCount: number;
  bootstrapTodos: (filters?: TodoSearch) => Promise<void>;
  createTodo: (input: TodoInput) => Promise<TodoDTO | undefined>;
  loadTodo: (id: string) => Promise<TodoDTO | undefined>;
  updateTodo: (
    id: string,
    patch: Partial<TodoInput>,
  ) => Promise<TodoDTO | undefined>;
  setTodoStatus: (id: string, status: TodoStatusDTO) => Promise<void>;
  deleteTodo: (id: string) => Promise<boolean>;
  clearTodoError: () => void;
}

export const createTodoService: ServiceCreator<TodoService> = (set, get) => {
  let generation = 0;
  let view = 0;
  let listRequest = 0;
  let savedChanges = 0;
  let currentFilters: TodoSearch | undefined;
  let detailRequest = 0;
  let isListStale = false;
  let detailTarget: string | undefined;
  const statusSaves = new Map<string, Promise<void>>();
  function withUnsavedStatus(todo: TodoDTO): TodoDTO {
    const { unsavedTodoStatuses } = get();
    const status = unsavedTodoStatuses.get(todo.id);
    if (!status) return todo;
    return { ...todo, status };
  }
  async function saveTodoStatus(todo: TodoDTO) {
    const { id } = todo;
    const { unsavedTodoStatuses } = get();
    const previousListRequest = listRequest;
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
      if (isUnconfirmed(failure)) {
        try {
          savedTodo = await container.get("ITodoRepository").getTodo(id);
          if (savedTodo.status === sentStatus) failure = undefined;
        } catch (error) {
          failure = error;
        }
      }
      const { unsavedTodoStatuses } = get();
      status = unsavedTodoStatuses.get(id);
      if (status === sentStatus || isCancelled(failure)) break;
    }
    statusSaves.delete(id);
    set((state) => {
      const unsavedTodoStatuses = new Map(state.unsavedTodoStatuses);
      unsavedTodoStatuses.delete(id);
      return { unsavedTodoStatuses };
    });
    if (isCancelled(failure)) return;
    if (failure) {
      const { status } = savedTodo;
      set((state) => {
        let selectedTodo = state.selectedTodo;
        if (selectedTodo?.id === id) selectedTodo = { ...selectedTodo, status };
        let todoError = state.todoError;
        if (currentFilters)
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
    if (!currentFilters && !isTodoBootstrapping) return;
    reconcileTodos(previousListRequest);
    set({ todoError });
  }
  async function refreshTodos() {
    const request = ++listRequest;
    isListStale = true;
    set({
      isTodoBootstrapping: true,
      todoError: undefined,
    });
    try {
      let todos: TodoDTO[];
      let includedChanges: number;
      do {
        includedChanges = savedChanges;
        todos = await container
          .get("ITodoRepository")
          .listTodos(currentFilters);
        if (request !== listRequest) return;
      } while (includedChanges !== savedChanges);
      isListStale = false;
      const shownTodos = todos.map(withUnsavedStatus);
      set((state) => ({ todos: keepIfEqual(state.todos, shownTodos) }));
    } catch (error) {
      if (request === listRequest)
        set({ todoError: clientError(error, TodoErrorCode.Loading) });
    } finally {
      if (request === listRequest) set({ isTodoBootstrapping: false });
    }
  }
  function reconcileTodos(previousListRequest: number) {
    savedChanges += 1;
    const { isTodoBootstrapping } = get();
    if (isTodoBootstrapping) return true;
    if (listRequest === previousListRequest) return false;
    void refreshTodos();
    return true;
  }
  async function submit<T>(
    errorCode: TodoErrorCode,
    send: () => Promise<T>,
    show: (result: T, isListFetched: boolean) => void,
  ): Promise<T | undefined> {
    const { isTodoSubmitting } = get();
    if (isTodoSubmitting) return undefined;
    const requestGeneration = generation;
    const previousListRequest = listRequest;
    const requestView = view;
    set({ isTodoSubmitting: true, todoError: undefined });
    try {
      const result = await send();
      if (requestGeneration !== generation) return undefined;
      show(result, reconcileTodos(previousListRequest));
      if (requestView !== view) return undefined;
      return result;
    } catch (error) {
      if (requestGeneration !== generation) return undefined;
      set({ todoError: clientError(error, errorCode) });
      return undefined;
    } finally {
      if (requestGeneration === generation) set({ isTodoSubmitting: false });
    }
  }
  function replaceSelectedTodo(id: string, todo?: TodoDTO) {
    if (detailTarget === id) detailRequest += 1;
    const { selectedTodo } = get();
    if (selectedTodo?.id === id || detailTarget === id)
      set({ selectedTodo: todo });
  }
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
      detailTarget = undefined;
      currentFilters = undefined;
      generation += 1;
      listRequest += 1;
      detailRequest += 1;
      view += 1;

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
      detailTarget = undefined;
      view += 1;
      detailRequest += 1;

      set({ selectedTodo: undefined, hasSelectedTodoError: false });
    },
    async bootstrapTodos(filters) {
      if (!areTodoFiltersEqual(currentFilters ?? {}, filters ?? {})) {
        view += 1;
        set({ todos: [] });
      }
      currentFilters = filters;
      const { selectedTodo, loadTodo } = get();
      const refresh = refreshTodos();
      if (selectedTodo) void loadTodo(selectedTodo.id);
      await refresh;
    },
    async createTodo(input) {
      const name = input.name.trim();
      if (!name) return undefined;
      const requestView = view;
      return submit(
        TodoErrorCode.Saving,
        () =>
          container.get("ITodoRepository").createTodo({
            name,
            description: input.description,
            dueDate: input.dueDate || undefined,
            status: input.status,
          }),
        (todo, isListFetched) => {
          if (isListFetched && requestView !== view) return;
          set((state) => ({
            todos: [todo, ...state.todos.filter((item) => item.id !== todo.id)],
          }));
        },
      );
    },
    async loadTodo(id) {
      detailTarget = id;
      view += 1;
      const request = ++detailRequest;
      const { todos } = get();
      const existing = todos.find((todo) => todo.id === id);
      if (existing && !isListStale) {
        set({ selectedTodo: existing });
        return existing;
      }
      set({
        todoError: undefined,
        selectedTodo: undefined,
        hasSelectedTodoError: false,
      });
      try {
        const todo = withUnsavedStatus(
          await container.get("ITodoRepository").getTodo(id),
        );
        if (request !== detailRequest) return undefined;
        set({ selectedTodo: todo });
        return todo;
      } catch (error) {
        if (request === detailRequest) {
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
      return submit(
        TodoErrorCode.Saving,
        async () => {
          await statusSaves.get(id);
          return container.get("ITodoRepository").updateTodo(id, {
            name: patch.name,
            description: patch.description,
            dueDate: patch.dueDate,
            status: patch.status,
          });
        },
        (todo) => {
          replaceSelectedTodo(id, todo);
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
      set({ todos: todos.map(withUnsavedStatus) });
      if (!statusSaves.has(id)) statusSaves.set(id, saveTodoStatus(todo));
      await statusSaves.get(id);
    },
    async deleteTodo(id) {
      const isDeleted = await submit(
        TodoErrorCode.Deleting,
        async () => {
          await statusSaves.get(id);
          await container.get("ITodoRepository").deleteTodo(id);
          return true;
        },
        () => {
          replaceSelectedTodo(id, undefined);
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

function isUnconfirmed(error: unknown) {
  return Boolean(error) && !(error instanceof ApiError) && !isCancelled(error);
}

function isCancelled(error: unknown) {
  return error instanceof Error && error.name === "AbortError";
}
