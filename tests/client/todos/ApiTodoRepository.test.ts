import { afterEach, describe, expect, test, vi } from "vitest";
import { ApiClient } from "~/client/shared/app/gateways/ApiClient";
import { ApiTodoRepository } from "~/modules/todos/client/app/repositories/ApiTodoRepository";
import { toTodoDueDateRequestValue } from "~/modules/todos/client/parsers/TodoDueDate";

const apiClient = new ApiClient(vi.fn());
const apiTodoRepository = new ApiTodoRepository(apiClient);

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

  test.each(["answer", "answer's body"])(
    "tells a missing %s from signing out in browsers that report both as cancelled",
    async (missing) => {
      const limits: AbortController[] = [];
      vi.spyOn(AbortSignal, "timeout").mockImplementation(() => {
        const limit = new AbortController();
        limits.push(limit);
        return limit.signal;
      });
      const requested = vi.fn();
      vi.stubGlobal("fetch", (_url: string, init: RequestInit) => {
        const cancelled = new Promise<never>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(new DOMException("Fetch is aborted", "AbortError")),
          );
        });
        requested();
        if (missing === "answer") return cancelled;
        return Promise.resolve({ ok: true, json: () => cancelled });
      });

      const late = apiTodoRepository.updateTodo(todoId, {
        status: "Completed",
      });
      const signedOut = apiTodoRepository.getTodo(todoId);
      const outcomes = Promise.allSettled([late, signedOut]);
      await vi.waitFor(() => expect(requested).toHaveBeenCalledTimes(2));
      limits[0]?.abort(new DOMException("No answer", "TimeoutError"));
      await expect(late).rejects.toMatchObject({ name: "TimeoutError" });
      apiClient.cancelPendingRequests();
      await expect(signedOut).rejects.toMatchObject({ name: "AbortError" });
      await outcomes;
    },
  );

  test("maps an empty date input to an explicit clear value", () => {
    expect(toTodoDueDateRequestValue("")).toBeNull();
    expect(toTodoDueDateRequestValue("2026-07-15")).toBe("2026-07-15");
  });
});
