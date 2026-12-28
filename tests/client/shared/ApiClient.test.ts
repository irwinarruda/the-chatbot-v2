import { afterEach, describe, expect, test, vi } from "vitest";
import { ApiClient } from "~/client/shared/app/gateways/ApiClient";
import { ApiError, parseApiError } from "~/client/shared/error/ApiError";
import { createDeferred } from "~/tests/support/create-deferred";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("ApiClient", () => {
  test("preserves server explanations and details with the real HTTP status", async () => {
    const response = Response.json(
      {
        message: "The note changed. Reload before saving.",
        action: "Reload the note",
        name: "Conflict",
        statusCode: 400,
        details: { note_id: "opaque-key" },
      },
      { status: 409 },
    );
    const error = await parseApiError(response);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      statusCode: 409,
      message: "The note changed. Reload before saving.",
      action: "Reload the note",
      details: { note_id: "opaque-key" },
    });
  });

  test.each(["<html>Bad gateway</html>", "", '{"unexpected":true}'])(
    "handles non-contract error bodies: %s",
    async (body) => {
      await expect(
        parseApiError(new Response(body, { status: 502 })),
      ).resolves.toMatchObject({
        statusCode: 502,
        message: "Request failed with 502",
      });
    },
  );

  test("expires the current session on unauthorized errors with empty bodies", async () => {
    const onUnauthorized = vi.fn();
    const client = new ApiClient(onUnauthorized);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 401 })),
    );
    await expect(client.request("/api/v1/web/notes")).rejects.toMatchObject({
      statusCode: 401,
    });
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  test("cancels a request that has its own time limit when the session ends", async () => {
    const client = new ApiClient(vi.fn());
    vi.stubGlobal(
      "fetch",
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(init.signal?.reason),
          );
        }),
    );
    const { signal } = new AbortController();
    const request = client.request("/api/v1/web/todos", { signal });
    client.cancelPendingRequests();
    await expect(request).rejects.toMatchObject({ name: "AbortError" });
  });

  test("sends a request with its own time limit in browsers that cannot combine signals", async () => {
    vi.spyOn(AbortSignal, "any").mockImplementation(() => {
      throw new TypeError("AbortSignal.any is not a function");
    });
    const client = new ApiClient(vi.fn());
    const fetchMock = vi.fn(async () => Response.json({}));
    vi.stubGlobal("fetch", fetchMock);
    const { signal } = new AbortController();
    await client.request("/api/v1/web/todos", { signal });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  test("a cancelled session's late 401 cannot expire its replacement", async () => {
    const oldResponse = createDeferred<Response>();
    const onUnauthorized = vi.fn();
    const client = new ApiClient(onUnauthorized);
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockReturnValueOnce(oldResponse.promise)
        .mockResolvedValueOnce(Response.json({ notes: [] })),
    );
    const oldRequest = client.request("/api/v1/web/notes");
    client.cancelPendingRequests();
    await expect(client.request("/api/v1/web/notes")).resolves.toBeInstanceOf(
      Response,
    );
    oldResponse.resolve(new Response(null, { status: 401 }));
    await expect(oldRequest).rejects.toMatchObject({ name: "AbortError" });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});
