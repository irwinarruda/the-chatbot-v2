import { describe, expect, test, vi } from "vitest";
import { create } from "zustand";
import { computed } from "zustand-computed-state";
import type { apiTodoRepository } from "~/client/modules/todos/app/repositories/ApiTodoRepository";
import {
  createTodoService,
  type TodoService,
} from "~/client/modules/todos/app/services/TodoService";
import { container } from "~/client/shared/container";
import type { TodoDTO } from "~/contracts/http/todos/todo";
import { createDeferred } from "~/tests/support/create-deferred";

const firstTodo: TodoDTO = {
  id: "first",
  name: "First",
  description: "First text",
  status: "Pending",
  createdAt: "2026-07-01T00:00:00.000Z",
  updatedAt: "2026-07-01T00:00:00.000Z",
};
const secondTodo: TodoDTO = { ...firstTodo, id: "second", name: "Second" };

function createService() {
  return {
    listTodos: vi.fn<typeof apiTodoRepository.listTodos>(async () => []),
    getTodo: vi.fn<typeof apiTodoRepository.getTodo>(async () => firstTodo),
    createTodo: vi.fn<typeof apiTodoRepository.createTodo>(
      async () => firstTodo,
    ),
    updateTodo: vi.fn<typeof apiTodoRepository.updateTodo>(
      async () => firstTodo,
    ),
    deleteTodo: vi.fn<typeof apiTodoRepository.deleteTodo>(async () => {}),
  };
}

describe("todoSlice", () => {
  test("keeps the newest search and ignores an older failed request", async () => {
    const pending = createDeferred<TodoDTO[]>();
    const service = createService();
    service.listTodos
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce([secondTodo]);
    container.register("TodoRepository", service);
    const store = create<TodoService>()(computed(createTodoService));
    const first = store.getState().bootstrapTodos({ q: "first" });
    await store.getState().bootstrapTodos({ q: "second" });
    pending.reject(new Error("Old request failed"));
    await first;
    expect(store.getState().todos).toEqual([secondTodo]);
    expect(store.getState().todoError).toBeUndefined();
    expect(store.getState().isTodoBootstrapping).toBe(false);
  });

  test("does not finish loading when an older search resolves first", async () => {
    const first = createDeferred<TodoDTO[]>();
    const second = createDeferred<TodoDTO[]>();
    const service = createService();
    service.listTodos
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    container.register("TodoRepository", service);
    const store = create<TodoService>()(computed(createTodoService));
    const firstLoad = store.getState().bootstrapTodos({ q: "first" });
    const secondLoad = store.getState().bootstrapTodos({ q: "second" });
    first.resolve([firstTodo]);
    await firstLoad;
    expect(store.getState().isTodoBootstrapping).toBe(true);
    expect(store.getState().todos).toEqual([]);
    second.resolve([secondTodo]);
    await secondLoad;
    expect(store.getState().todos).toEqual([secondTodo]);
  });

  test("ignores a detail response after selecting another cached todo", async () => {
    const pending = createDeferred<TodoDTO>();
    const service = createService();
    service.getTodo.mockReturnValueOnce(pending.promise);
    container.register("TodoRepository", service);
    const store = create<TodoService>()(computed(createTodoService));
    store.setState({ todos: [secondTodo], selectedTodo: firstTodo });
    const firstLoad = store.getState().loadTodo(firstTodo.id);
    expect(store.getState().selectedTodo).toBeUndefined();
    await store.getState().loadTodo(secondTodo.id);
    pending.resolve(firstTodo);
    await firstLoad;
    expect(store.getState().selectedTodo).toEqual(secondTodo);
  });

  test("preserves another selected todo when saving or deleting completes", async () => {
    const pending = createDeferred<TodoDTO>();
    const service = createService();
    service.updateTodo.mockReturnValueOnce(pending.promise);
    container.register("TodoRepository", service);
    const store = create<TodoService>()(computed(createTodoService));
    store.setState({ todos: [firstTodo, secondTodo], selectedTodo: firstTodo });
    const saving = store
      .getState()
      .updateTodo(firstTodo.id, { name: "Updated" });
    await store.getState().loadTodo(secondTodo.id);
    pending.resolve({ ...firstTodo, name: "Updated" });
    await saving;
    expect(store.getState().selectedTodo).toEqual(secondTodo);
    expect(await store.getState().deleteTodo(firstTodo.id)).toBe(true);
    expect(store.getState().selectedTodo).toEqual(secondTodo);
  });
  test("reset rejects a pending delete and its error without affecting a new submission", async () => {
    const deletion = createDeferred<void>();
    const creation = createDeferred<TodoDTO>();
    const service = createService();
    service.deleteTodo.mockReturnValueOnce(deletion.promise);
    service.createTodo.mockReturnValueOnce(creation.promise);
    container.register("TodoRepository", service);
    const store = create<TodoService>()(computed(createTodoService));
    store.setState({ todos: [firstTodo] });
    const old = store.getState().deleteTodo(firstTodo.id);
    store.getState().resetTodos();
    const current = store
      .getState()
      .createTodo({ name: "Second", description: "", status: "Pending" });
    deletion.reject(new Error("Old error"));
    expect(await old).toBe(false);
    expect(store.getState().todoError).toBeUndefined();
    expect(store.getState().isTodoSubmitting).toBe(true);
    creation.resolve(secondTodo);
    await current;
    expect(store.getState().todos).toEqual([secondTodo]);
  });

  test("a stale list cannot restore a deleted todo", async () => {
    const list = createDeferred<TodoDTO[]>();
    const service = createService();
    service.listTodos.mockReturnValueOnce(list.promise);
    container.register("TodoRepository", service);
    const store = create<TodoService>()(computed(createTodoService));
    store.setState({ todos: [firstTodo] });
    const loading = store.getState().bootstrapTodos();
    await store.getState().deleteTodo(firstTodo.id);
    list.resolve([firstTodo]);
    await loading;
    expect(store.getState().todos).toEqual([]);
  });
});

describe("Todo list and write ordering", () => {
  test.each(["list-first", "write-first", "write-failed"] as const)(
    "retains existing records when the initial load overlaps a create: %s",
    async (order) => {
      const list = createDeferred<TodoDTO[]>();
      const write = createDeferred<TodoDTO>();
      const service = createService();
      service.listTodos
        .mockReturnValueOnce(list.promise)
        .mockResolvedValue([firstTodo, secondTodo]);
      service.createTodo.mockReturnValueOnce(write.promise);
      container.register("TodoRepository", service);
      const store = create<TodoService>()(computed(createTodoService));
      const loading = store.getState().bootstrapTodos();
      const creating = store
        .getState()
        .createTodo({ name: "First", description: "", status: "Pending" });
      expect(store.getState().isTodoBootstrapping).toBe(true);
      if (order === "list-first") {
        list.resolve([secondTodo]);
        await loading;
      }
      if (order === "write-failed") write.reject(new Error("Write failed"));
      else write.resolve(firstTodo);
      await creating;
      if (order !== "list-first") {
        list.resolve([secondTodo]);
        await loading;
      }
      if (order === "write-failed") {
        expect(store.getState().todos).toEqual([secondTodo]);
        expect(store.getState().todoError).toBe("saving");
      } else expect(store.getState().todos).toEqual([firstTodo, secondTodo]);
      expect(store.getState().isTodoBootstrapping).toBe(false);
      expect(store.getState().isTodoSubmitting).toBe(false);
    },
  );

  test("refreshes the current search after an earlier create without opening its detail", async () => {
    const write = createDeferred<TodoDTO>();
    const service = createService();
    service.createTodo.mockReturnValueOnce(write.promise);
    service.listTodos.mockResolvedValue([secondTodo]);
    container.register("TodoRepository", service);
    const store = create<TodoService>()(computed(createTodoService));
    const creating = store
      .getState()
      .createTodo({ name: "First", description: "", status: "Pending" });
    await store.getState().bootstrapTodos({ q: "Second" });
    write.resolve(firstTodo);
    expect(await creating).toBeUndefined();
    expect(store.getState().todos).toEqual([secondTodo]);
    expect(service.listTodos).toHaveBeenLastCalledWith({ q: "Second" });
    expect(store.getState().selectedTodo).toBeUndefined();
  });

  test("keeps the last todos on screen while they are fetched again and after a failure", async () => {
    const again = createDeferred<TodoDTO[]>();
    const service = createService();
    service.listTodos
      .mockResolvedValueOnce([firstTodo])
      .mockReturnValueOnce(again.promise)
      .mockResolvedValueOnce([secondTodo]);
    container.register("TodoRepository", service);
    const store = create<TodoService>()(computed(createTodoService));
    await store.getState().bootstrapTodos();
    const refresh = store.getState().bootstrapTodos();
    expect(store.getState().todos).toEqual([firstTodo]);
    again.reject(new Error("Offline"));
    await refresh;
    expect(store.getState().todos).toEqual([firstTodo]);
    expect(store.getState().todoError).toBe("loading");
    await store.getState().bootstrapTodos();
    expect(store.getState().todos).toEqual([secondTodo]);
  });

  test("ticks a second todo while the list is still being fetched again", async () => {
    const list = createDeferred<TodoDTO[]>();
    const saved = [
      { ...firstTodo, status: "Completed" as const },
      { ...secondTodo, status: "Completed" as const },
    ];
    const service = createService();
    service.listTodos
      .mockReturnValueOnce(list.promise)
      .mockResolvedValue(saved);
    service.updateTodo
      .mockResolvedValueOnce(saved[0])
      .mockResolvedValueOnce(saved[1]);
    container.register("TodoRepository", service);
    const store = create<TodoService>()(computed(createTodoService));
    store.setState({ todos: [firstTodo, secondTodo] });
    const refresh = store.getState().bootstrapTodos();

    await store.getState().updateTodo(firstTodo.id, { status: "Completed" });
    expect(store.getState().todos).toEqual([saved[0], secondTodo]);
    expect(store.getState().isTodoSubmitting).toBe(false);
    await store.getState().updateTodo(secondTodo.id, { status: "Completed" });
    expect(store.getState().todos).toEqual(saved);

    list.resolve([firstTodo, secondTodo]);
    await refresh;
    expect(store.getState().todos).toEqual(saved);
    expect(service.listTodos).toHaveBeenCalledTimes(2);
  });

  test("drops the last todos as soon as the search changes", async () => {
    const pending = createDeferred<TodoDTO[]>();
    const service = createService();
    service.listTodos
      .mockResolvedValueOnce([firstTodo])
      .mockReturnValueOnce(pending.promise);
    container.register("TodoRepository", service);
    const store = create<TodoService>()(computed(createTodoService));
    await store.getState().bootstrapTodos({ q: "first" });
    const refresh = store.getState().bootstrapTodos({ q: "second" });
    expect(store.getState().todos).toEqual([]);
    pending.resolve([secondTodo]);
    await refresh;
    expect(store.getState().todos).toEqual([secondTodo]);
  });

  test("never opens the kept copy of a todo for editing while the list is fetched again", async () => {
    const changed = { ...firstTodo, description: "Changed in WhatsApp" };
    const service = createService();
    service.listTodos.mockResolvedValue([firstTodo]);
    service.getTodo.mockResolvedValue(changed);
    container.register("TodoRepository", service);
    const store = create<TodoService>()(computed(createTodoService));
    await store.getState().bootstrapTodos();

    const opened = store.getState().loadTodo(firstTodo.id);
    const refresh = store.getState().bootstrapTodos();
    expect(store.getState().selectedTodo).toBeUndefined();
    await Promise.all([opened, refresh]);
    await vi.waitFor(() =>
      expect(store.getState().selectedTodo).toEqual(changed),
    );
  });

  test("fetches a todo alone before editing when the last list refresh failed", async () => {
    const changed = { ...firstTodo, description: "Changed in WhatsApp" };
    const service = createService();
    service.listTodos
      .mockResolvedValueOnce([firstTodo])
      .mockRejectedValueOnce(new Error("Offline"));
    service.getTodo.mockResolvedValue(changed);
    container.register("TodoRepository", service);
    const store = create<TodoService>()(computed(createTodoService));
    await store.getState().bootstrapTodos();
    await store.getState().bootstrapTodos();

    await store.getState().loadTodo(firstTodo.id);
    expect(store.getState().selectedTodo).toEqual(changed);
  });

  test("does not redraw the todos when fetching them again brings the same data", async () => {
    const service = createService();
    service.listTodos.mockImplementation(async () => [{ ...firstTodo }]);
    container.register("TodoRepository", service);
    const store = create<TodoService>()(computed(createTodoService));
    await store.getState().bootstrapTodos();
    const { todos } = store.getState();
    await store.getState().bootstrapTodos();
    expect(store.getState().todos).toBe(todos);
  });

  test("says a todo failed to load until it is opened again or closed", async () => {
    const service = createService();
    service.listTodos
      .mockResolvedValueOnce([firstTodo])
      .mockRejectedValueOnce(new Error("Offline"));
    service.getTodo
      .mockRejectedValueOnce(new Error("Offline"))
      .mockResolvedValueOnce(firstTodo)
      .mockRejectedValueOnce(new Error("Offline"));
    container.register("TodoRepository", service);
    const store = create<TodoService>()(computed(createTodoService));
    await store.getState().bootstrapTodos();
    await store.getState().bootstrapTodos();
    expect(store.getState().hasSelectedTodoError).toBe(false);

    await store.getState().loadTodo(firstTodo.id);
    expect(store.getState().hasSelectedTodoError).toBe(true);
    const retry = store.getState().loadTodo(firstTodo.id);
    expect(store.getState().hasSelectedTodoError).toBe(false);
    await retry;
    expect(store.getState().selectedTodo).toEqual(firstTodo);

    await store.getState().loadTodo(firstTodo.id);
    expect(store.getState().hasSelectedTodoError).toBe(true);
    store.getState().closeTodo();
    expect(store.getState().hasSelectedTodoError).toBe(false);
  });
});
