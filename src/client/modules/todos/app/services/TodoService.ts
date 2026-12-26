import type { StateCreator } from "zustand";
import { compute } from "zustand-computed-state";
import type { TodoFiltersDTO } from "~/client/modules/todos/app/dtos/TodoFiltersDTO";
import { container } from "~/client/shared/container";
import { type ApiError, clientError } from "~/client/shared/error/ApiError";
import { keepIfEqual } from "~/client/shared/utils/keepIfEqual";
import type { TodoDTO, TodoStatusDTO } from "~/contracts/http/todos/todo";

export type TodoErrorCode = "loading" | "saving" | "deleting";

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
  isTodoBootstrapping: boolean;
  isTodoSubmitting: boolean;
  todoError?: TodoErrorCode | ApiError;
  resetTodos: () => void;
  closeTodo: () => void;
  hasTodos: boolean;
  pendingTodoCount: number;
  completedTodoCount: number;
  bootstrapTodos: (filters?: TodoFiltersDTO) => Promise<void>;
  createTodo: (input: TodoInput) => Promise<TodoDTO | undefined>;
  loadTodo: (id: string) => Promise<TodoDTO | undefined>;
  updateTodo: (
    id: string,
    patch: Partial<TodoInput>,
  ) => Promise<TodoDTO | undefined>;
  deleteTodo: (id: string) => Promise<boolean>;
  clearTodoError: () => void;
}

export const createTodoService: StateCreator<TodoService> = (set, get) => {
  let generation = 0;
  let view = 0;
  let listRequest = 0;
  let savedChanges = 0;
  let currentFilters: TodoFiltersDTO | undefined;
  let detailRequest = 0;
  let isListStale = false;
  let detailTarget: string | undefined;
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
        todos = await container.get("TodoRepository").listTodos(currentFilters);
        if (request !== listRequest) return;
      } while (includedChanges !== savedChanges);
      isListStale = false;
      set((state) => ({ todos: keepIfEqual(state.todos, todos) }));
    } catch (error) {
      if (request === listRequest)
        set({ todoError: clientError(error, "loading") });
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
  return {
    todos: [],
    selectedTodo: undefined,
    hasSelectedTodoError: false,
    isTodoBootstrapping: false,
    isTodoSubmitting: false,
    todoError: undefined,
    ...compute("todo", get, (state) => ({
      hasTodos: state.todos.length > 0,
      pendingTodoCount: state.todos.filter((todo) => todo.status === "Pending")
        .length,
      completedTodoCount: state.todos.filter(
        (todo) => todo.status === "Completed",
      ).length,
    })),
    resetTodos() {
      detailTarget = undefined;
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
      if (
        currentFilters?.q !== filters?.q ||
        currentFilters?.dueDate !== filters?.dueDate ||
        currentFilters?.due !== filters?.due ||
        currentFilters?.status !== filters?.status
      ) {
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
      const { isTodoSubmitting } = get();
      const name = input.name.trim();
      if (!name || isTodoSubmitting) return undefined;
      const requestGeneration = generation;
      const previousListRequest = listRequest;
      const requestView = view;
      set({ isTodoSubmitting: true, todoError: undefined });
      try {
        const todo = await container.get("TodoRepository").createTodo({
          name,
          description: input.description,
          dueDate: input.dueDate || undefined,
          status: input.status,
        });
        if (requestGeneration !== generation) return undefined;
        const isListFetched = reconcileTodos(previousListRequest);
        if (!isListFetched || requestView === view)
          set((state) => ({
            todos: [todo, ...state.todos.filter((item) => item.id !== todo.id)],
          }));
        if (requestView !== view) return undefined;
        return todo;
      } catch (error) {
        if (requestGeneration !== generation) return undefined;
        set({ todoError: clientError(error, "saving") });
        return undefined;
      } finally {
        if (requestGeneration === generation) set({ isTodoSubmitting: false });
      }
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
        const todo = await container.get("TodoRepository").getTodo(id);
        if (request !== detailRequest) return undefined;
        set({ selectedTodo: todo });
        return todo;
      } catch (error) {
        if (request === detailRequest) {
          set({
            todoError: clientError(error, "loading"),
            selectedTodo: undefined,
            hasSelectedTodoError: true,
          });
        }
        return undefined;
      }
    },
    async updateTodo(id, patch) {
      const { isTodoSubmitting } = get();
      if (isTodoSubmitting) return undefined;
      const requestGeneration = generation;
      const previousListRequest = listRequest;
      const requestView = view;
      set({ isTodoSubmitting: true, todoError: undefined });
      try {
        const todo = await container.get("TodoRepository").updateTodo(id, {
          name: patch.name,
          description: patch.description,
          dueDate: patch.dueDate,
          status: patch.status,
        });
        if (requestGeneration !== generation) return undefined;
        reconcileTodos(previousListRequest);
        if (detailTarget === id) detailRequest += 1;
        set((state) => {
          let selectedTodo = state.selectedTodo;
          if (selectedTodo?.id === id || detailTarget === id)
            selectedTodo = todo;
          return {
            todos: state.todos.map((item) => {
              if (item.id === id) return todo;
              return item;
            }),
            selectedTodo,
          };
        });
        if (requestView !== view) return undefined;
        return todo;
      } catch (error) {
        if (requestGeneration !== generation) return undefined;
        set({ todoError: clientError(error, "saving") });
        return undefined;
      } finally {
        if (requestGeneration === generation) set({ isTodoSubmitting: false });
      }
    },
    async deleteTodo(id) {
      const { isTodoSubmitting } = get();
      if (isTodoSubmitting) return false;
      const requestGeneration = generation;
      const previousListRequest = listRequest;
      const requestView = view;
      set({ isTodoSubmitting: true, todoError: undefined });
      try {
        await container.get("TodoRepository").deleteTodo(id);
        if (requestGeneration !== generation) return false;
        reconcileTodos(previousListRequest);
        if (detailTarget === id) detailRequest += 1;
        set((state) => {
          let selectedTodo = state.selectedTodo;
          if (selectedTodo?.id === id || detailTarget === id)
            selectedTodo = undefined;
          return {
            todos: state.todos.filter((todo) => todo.id !== id),
            selectedTodo,
          };
        });
        return requestView === view;
      } catch (error) {
        if (requestGeneration !== generation) return false;
        set({ todoError: clientError(error, "deleting") });
        return false;
      } finally {
        if (requestGeneration === generation) set({ isTodoSubmitting: false });
      }
    },
    clearTodoError() {
      set({ todoError: undefined });
    },
  };
};
