import { afterEach, describe, expect, test, vi } from "vitest";
import { apiTodoRepository } from "~/client/modules/todos/app/repositories/ApiTodoRepository";
import { toTodoDueDateRequestValue } from "~/client/modules/todos/parsers/TodoDueDate";

const todoId = "d8749e8c-57a9-4b9c-b6f7-392238f63312";
const todoResponse = {
  todo: {
    id: todoId,
    name: "Ship it",
    description: "",
    status: "Pending",
    createdAt: "2026-07-14T12:00:00.000Z",
    updatedAt: "2026-07-14T12:00:00.000Z",
  },
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("apiTodoRepository", () => {
  test("serializes omitted, cleared, and date-only due dates distinctly", async () => {
    const fetchMock = vi.fn(async (..._args: Parameters<typeof fetch>) =>
      Response.json(todoResponse, { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await apiTodoRepository.updateTodo(todoId, { status: "Completed" });
    await apiTodoRepository.updateTodo(todoId, { dueDate: null });
    await apiTodoRepository.updateTodo(todoId, { dueDate: "2026-07-15" });

    const requestBodies = fetchMock.mock.calls.map(([, init]) =>
      JSON.parse(String(init?.body)),
    );
    expect(requestBodies[0]).not.toHaveProperty("dueDate");
    expect(requestBodies[1]).toMatchObject({ dueDate: null });
    expect(requestBodies[2]).toMatchObject({ dueDate: "2026-07-15" });
  });

  test("lets a tick outlive the page but not a long text the browser would refuse", async () => {
    const fetchMock = vi.fn(async (..._args: Parameters<typeof fetch>) =>
      Response.json(todoResponse, { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await apiTodoRepository.updateTodo(todoId, { status: "Completed" });
    await apiTodoRepository.updateTodo(todoId, { description: "Long text" });

    expect(fetchMock.mock.calls.map(([, init]) => init?.keepalive)).toEqual([
      true,
      false,
    ]);
  });

  test("gives up on a tick and on reading a todo when no answer comes", async () => {
    vi.spyOn(AbortSignal, "timeout").mockImplementation(() =>
      AbortSignal.abort(new DOMException("No answer", "TimeoutError")),
    );
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      init.signal?.throwIfAborted();
      return Response.json(todoResponse);
    });

    await expect(
      apiTodoRepository.updateTodo(todoId, { status: "Completed" }),
    ).rejects.toMatchObject({ name: "TimeoutError" });
    await expect(apiTodoRepository.getTodo(todoId)).rejects.toMatchObject({
      name: "TimeoutError",
    });
    await expect(
      apiTodoRepository.updateTodo(todoId, { description: "Long text" }),
    ).resolves.toMatchObject({ id: todoId });
  });

  test("maps an empty date input to an explicit clear value", () => {
    expect(toTodoDueDateRequestValue("")).toBeNull();
    expect(toTodoDueDateRequestValue("2026-07-15")).toBe("2026-07-15");
  });
});
