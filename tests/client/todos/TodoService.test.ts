import { describe, expect, test, vi } from "vitest";
import { create } from "zustand";
import { computed } from "zustand-computed-state";
import type { apiTodoRepository } from "~/client/modules/todos/app/repositories/ApiTodoRepository";
import {
  createTodoService,
  type TodoService,
} from "~/client/modules/todos/app/services/TodoService";
import { container } from "~/client/shared/container";
import { ApiError } from "~/client/shared/error/ApiError";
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

describe("Ticking todos", () => {
  const tickedFirst: TodoDTO = { ...firstTodo, status: "Completed" };
  const tickedSecond: TodoDTO = { ...secondTodo, status: "Completed" };

  function createTickStore(repository: ReturnType<typeof createService>) {
    container.register("TodoRepository", repository);
    return create<TodoService>()(computed(createTodoService));
  }

  test("shows every tick at once and saves each one without waiting for the others", async () => {
    const first = createDeferred<TodoDTO>();
    const second = createDeferred<TodoDTO>();
    const service = createService();
    service.listTodos.mockResolvedValue([firstTodo, secondTodo]);
    service.updateTodo
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const store = createTickStore(service);
    await store.getState().bootstrapTodos({ status: "Pending" });
    const ticks = [
      store.getState().setTodoStatus("first", "Completed"),
      store.getState().setTodoStatus("second", "Completed"),
    ];
    expect(store.getState().completedTodoCount).toBe(2);
    expect(service.updateTodo.mock.calls).toEqual([
      ["first", { status: "Completed" }],
      ["second", { status: "Completed" }],
    ]);
    second.resolve(tickedSecond);
    first.resolve(tickedFirst);
    await Promise.all(ticks);
    expect(store.getState().todos).toEqual([tickedFirst, tickedSecond]);
    expect(service.listTodos).toHaveBeenCalledTimes(1);
  });

  test("sends the last wish for one todo only after the earlier one was answered", async () => {
    const tick = createDeferred<TodoDTO>();
    const service = createService();
    service.listTodos.mockResolvedValue([firstTodo]);
    service.updateTodo
      .mockReturnValueOnce(tick.promise)
      .mockResolvedValueOnce(firstTodo);
    const store = createTickStore(service);
    await store.getState().bootstrapTodos({ status: "Pending" });
    void store.getState().setTodoStatus("first", "Completed");
    void store.getState().setTodoStatus("first", "Pending");
    void store.getState().setTodoStatus("first", "Completed");
    const last = store.getState().setTodoStatus("first", "Pending");
    expect(store.getState().todos).toEqual([firstTodo]);
    expect(service.updateTodo).toHaveBeenCalledTimes(1);
    tick.resolve(tickedFirst);
    await last;
    expect(service.updateTodo.mock.calls).toEqual([
      ["first", { status: "Completed" }],
      ["first", { status: "Pending" }],
    ]);
    expect(store.getState().todos).toEqual([firstTodo]);
  });

  test("undoes a refused tick in the list and the open detail and says so", async () => {
    const tick = createDeferred<TodoDTO>();
    const service = createService();
    service.listTodos.mockResolvedValue([firstTodo, secondTodo]);
    service.updateTodo
      .mockReturnValueOnce(tick.promise)
      .mockResolvedValueOnce(tickedSecond);
    const store = createTickStore(service);
    await store.getState().bootstrapTodos({ status: "Pending" });
    const refused = store.getState().setTodoStatus("first", "Completed");
    await store.getState().setTodoStatus("second", "Completed");
    await store.getState().loadTodo("first");
    expect(store.getState().selectedTodo).toEqual(tickedFirst);
    tick.reject(new Error("Connection dropped"));
    await refused;
    expect(store.getState().todos).toEqual([firstTodo, tickedSecond]);
    expect(store.getState().selectedTodo).toEqual(firstTodo);
    expect(store.getState().todoError).toBe("saving");
  });

  test("goes back to the last saved status when a second change is refused", async () => {
    const service = createService();
    service.listTodos.mockResolvedValue([firstTodo]);
    service.getTodo.mockResolvedValue(tickedFirst);
    service.updateTodo
      .mockResolvedValueOnce(tickedFirst)
      .mockRejectedValueOnce(new Error("Connection dropped"));
    const store = createTickStore(service);
    await store.getState().bootstrapTodos({ status: "Pending" });
    void store.getState().setTodoStatus("first", "Completed");
    await store.getState().setTodoStatus("first", "Pending");
    expect(store.getState().todos).toEqual([tickedFirst]);
    expect(store.getState().todoError).toBe("saving");
  });

  test("names a todo as unsaved from the tap until its last wish is answered", async () => {
    const tick = createDeferred<TodoDTO>();
    const untick = createDeferred<TodoDTO>();
    const service = createService();
    service.listTodos.mockResolvedValue([firstTodo, secondTodo]);
    service.updateTodo
      .mockReturnValueOnce(tick.promise)
      .mockReturnValueOnce(untick.promise);
    const store = createTickStore(service);
    const unsavedIds = () => [...store.getState().unsavedTodoStatuses.keys()];
    await store.getState().bootstrapTodos({ status: "Pending" });
    void store.getState().setTodoStatus("first", "Completed");
    const last = store.getState().setTodoStatus("first", "Pending");
    expect(unsavedIds()).toEqual(["first"]);
    tick.resolve(tickedFirst);
    await vi.waitFor(() => expect(service.updateTodo).toHaveBeenCalledTimes(2));
    expect(unsavedIds()).toEqual(["first"]);
    untick.resolve(firstTodo);
    await last;
    expect(unsavedIds()).toEqual([]);
  });

  test("keeps a tick the server saved although its answer was lost", async () => {
    const service = createService();
    service.listTodos.mockResolvedValue([firstTodo]);
    service.updateTodo.mockRejectedValueOnce(new Error("Connection dropped"));
    service.getTodo.mockResolvedValue(tickedFirst);
    const store = createTickStore(service);
    await store.getState().bootstrapTodos({ status: "Pending" });
    await store.getState().setTodoStatus("first", "Completed");
    expect(store.getState().todos).toEqual([tickedFirst]);
    expect(store.getState().todoError).toBeUndefined();
  });

  test("undoes a tick the server refused without asking for the todo again", async () => {
    const refusal = new ApiError("Todo not found", 404);
    const service = createService();
    service.listTodos.mockResolvedValue([firstTodo]);
    service.updateTodo.mockRejectedValueOnce(refusal);
    const store = createTickStore(service);
    await store.getState().bootstrapTodos({ status: "Pending" });
    await store.getState().setTodoStatus("first", "Completed");
    expect(service.getTodo).not.toHaveBeenCalled();
    expect(store.getState().todos).toEqual([firstTodo]);
    expect(store.getState().todoError).toBe(refusal);
  });

  test("keeps a pending tick through a list load and refreshes that list once it is saved", async () => {
    const tick = createDeferred<TodoDTO>();
    const service = createService();
    service.listTodos
      .mockResolvedValueOnce([firstTodo, secondTodo])
      .mockResolvedValueOnce([firstTodo])
      .mockResolvedValueOnce([tickedFirst]);
    service.updateTodo
      .mockReturnValueOnce(tick.promise)
      .mockRejectedValueOnce(new Error("Connection dropped"));
    const store = createTickStore(service);
    await store.getState().bootstrapTodos({ status: "Pending" });
    const saving = store.getState().setTodoStatus("first", "Completed");
    const refused = store.getState().setTodoStatus("second", "Completed");
    await store.getState().bootstrapTodos({ status: "all" });
    await refused;
    store.setState({ todoError: "saving" });
    expect(store.getState().todos).toEqual([tickedFirst]);
    tick.resolve(tickedFirst);
    await saving;
    expect(service.listTodos).toHaveBeenCalledTimes(3);
    expect(service.listTodos).toHaveBeenLastCalledWith({ status: "all" });
    expect(store.getState().todos).toEqual([tickedFirst]);
    expect(store.getState().todoError).toBe("saving");
  });

  test("keeps saving after the page is left and shows the wish on the way back", async () => {
    const tick = createDeferred<TodoDTO>();
    const untick = createDeferred<TodoDTO>();
    const service = createService();
    service.listTodos.mockResolvedValue([tickedFirst]);
    service.updateTodo
      .mockReturnValueOnce(tick.promise)
      .mockReturnValueOnce(untick.promise);
    const store = createTickStore(service);
    store.setState({ todos: [firstTodo] });
    void store.getState().setTodoStatus("first", "Completed");
    const last = store.getState().setTodoStatus("first", "Pending");
    store.getState().resetTodos();
    tick.resolve(tickedFirst);
    await store.getState().bootstrapTodos({ status: "all" });
    expect(service.updateTodo).toHaveBeenLastCalledWith("first", {
      status: "Pending",
    });
    expect(store.getState().todos).toEqual([firstTodo]);
    service.listTodos.mockResolvedValue([firstTodo]);
    untick.resolve(firstTodo);
    await last;
    expect(store.getState().todos).toEqual([firstTodo]);
    expect(service.listTodos).toHaveBeenCalledTimes(2);
  });

  test("undoes a refused tick in the home list without announcing it there", async () => {
    const tick = createDeferred<TodoDTO>();
    const service = createService();
    service.listTodos.mockResolvedValue([firstTodo]);
    service.updateTodo.mockReturnValueOnce(tick.promise);
    const store = createTickStore(service);
    await store.getState().bootstrapTodos({ status: "Pending" });
    const refused = store.getState().setTodoStatus("first", "Completed");
    store.getState().resetTodos();
    await store.getState().bootstrapTodos();
    expect(store.getState().pendingTodoCount).toBe(0);
    tick.reject(new ApiError("Todo not found", 404));
    await refused;
    expect(store.getState().pendingTodoCount).toBe(1);
    expect(store.getState().todoError).toBeUndefined();
    expect(service.listTodos).toHaveBeenCalledTimes(2);
  });

  test("sends nothing more once signing out cancelled the pending tick", async () => {
    const tick = createDeferred<TodoDTO>();
    const service = createService();
    service.listTodos.mockResolvedValue([firstTodo]);
    service.updateTodo.mockReturnValueOnce(tick.promise);
    const store = createTickStore(service);
    await store.getState().bootstrapTodos({ status: "Pending" });
    void store.getState().setTodoStatus("first", "Completed");
    const last = store.getState().setTodoStatus("first", "Pending");
    tick.reject(new DOMException("Signed out", "AbortError"));
    store.getState().resetTodos();
    await last;
    expect(service.updateTodo).toHaveBeenCalledTimes(1);
    expect(service.listTodos).toHaveBeenCalledTimes(1);
    expect(store.getState().todos).toEqual([]);
    expect(store.getState().todoError).toBeUndefined();
  });

  test.each(["updateTodo", "deleteTodo"] as const)(
    "%s of a todo waits for its pending tick",
    async (action) => {
      const tick = createDeferred<TodoDTO>();
      const service = createService();
      service.listTodos.mockResolvedValue([firstTodo]);
      service.updateTodo.mockReturnValueOnce(tick.promise);
      const store = createTickStore(service);
      await store.getState().bootstrapTodos({ status: "Pending" });
      void store.getState().setTodoStatus("first", "Completed");
      const writing = store.getState()[action]("first", { status: "Pending" });
      expect(service.updateTodo).toHaveBeenCalledTimes(1);
      expect(service.deleteTodo).not.toHaveBeenCalled();
      tick.resolve(tickedFirst);
      await writing;
      const isDelete = action === "deleteTodo";
      expect(service.deleteTodo).toHaveBeenCalledTimes(isDelete ? 1 : 0);
      expect(service.updateTodo).toHaveBeenCalledTimes(isDelete ? 1 : 2);
      expect(store.getState().todos).toEqual(isDelete ? [] : [firstTodo]);
    },
  );

  test.each(["list-first", "tick-first"] as const)(
    "never hides a tick made on the kept list while it is fetched again: %s",
    async (order) => {
      const again = createDeferred<TodoDTO[]>();
      const tick = createDeferred<TodoDTO>();
      const service = createService();
      service.listTodos
        .mockResolvedValueOnce([firstTodo, secondTodo])
        .mockReturnValueOnce(again.promise)
        .mockResolvedValue([tickedFirst, secondTodo]);
      service.updateTodo.mockReturnValueOnce(tick.promise);
      const store = createTickStore(service);
      await store.getState().bootstrapTodos({ status: "all" });
      const refresh = store.getState().bootstrapTodos({ status: "all" });
      const statuses: Array<string | undefined> = [];
      const saving = store.getState().setTodoStatus("first", "Completed");
      store.subscribe((state) => statuses.push(state.todos[0]?.status));
      if (order === "tick-first") {
        tick.resolve(tickedFirst);
        await saving;
      }
      again.resolve([firstTodo, secondTodo]);
      await refresh;
      tick.resolve(tickedFirst);
      await saving;
      expect(new Set(statuses)).toEqual(new Set(["Completed"]));
      expect(store.getState().todos).toEqual([tickedFirst, secondTodo]);
      expect(service.listTodos).toHaveBeenCalledTimes(
        order === "tick-first" ? 3 : 2,
      );
    },
  );

  test("does not reload the open todo when a saved tick refreshes the list", async () => {
    const tick = createDeferred<TodoDTO>();
    const service = createService();
    service.listTodos.mockResolvedValue([firstTodo, secondTodo]);
    service.updateTodo.mockReturnValueOnce(tick.promise);
    const store = createTickStore(service);
    await store.getState().bootstrapTodos({ status: "all" });
    const saving = store.getState().setTodoStatus("first", "Completed");
    await store.getState().bootstrapTodos({ status: "all" });
    await store.getState().loadTodo("second");
    const { selectedTodo } = store.getState();
    tick.resolve(tickedFirst);
    await saving;
    expect(service.listTodos).toHaveBeenCalledTimes(3);
    expect(store.getState().selectedTodo).toBe(selectedTodo);
    expect(service.getTodo).not.toHaveBeenCalled();
  });
});
