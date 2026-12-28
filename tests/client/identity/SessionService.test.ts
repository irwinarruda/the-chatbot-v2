import { afterEach, describe, expect, test, vi } from "vitest";
import { container } from "~/client/shared/container";
import { bootstrapAppContainer } from "~/client/shared/container/app";
import { ApiError } from "~/client/shared/error/ApiError";
import { useApp } from "~/client/shared/stores/app";
import { createSessionService } from "~/modules/identity/client/app/services/SessionService";
import type { CurrentUserDTO } from "~/modules/identity/contracts/http/identity";
import type { NoteDTO } from "~/modules/notes/contracts/http/note";
import { createDeferred } from "~/tests/support/create-deferred";
import {
  createResetsBesidesChat,
  createServiceStore,
} from "~/tests/support/create-service-store";

function createSessionStore(resetChat = vi.fn()) {
  return createServiceStore(createSessionService, () => ({
    ...createResetsBesidesChat(),
    resetChat,
  }));
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("sessionSlice", () => {
  test("asks the session repository whether the web app is signed in", async () => {
    container.register("ISessionRepository", {
      hasWebAccess: async () => false,
      getCurrentUser: vi.fn(),
      logout: vi.fn(),
      cancelPendingRequests: vi.fn(),
    });
    const store = createSessionStore();
    expect(await store.getState().hasWebAccess()).toBe(false);
  });

  test("logout clears feature state immediately and rejects an earlier user load", async () => {
    const user = createDeferred<CurrentUserDTO>();
    const logout = createDeferred<void>();
    const reset = vi.fn();
    const service = {
      hasWebAccess: async () => true,
      getCurrentUser: () => user.promise,
      logout: () => logout.promise,
      cancelPendingRequests: vi.fn(),
    };
    container.register("ISessionRepository", service);
    const store = createSessionStore(reset);
    const loading = store.getState().bootstrapSession();
    const leaving = store.getState().logout();
    expect(reset).toHaveBeenCalledOnce();
    expect(service.cancelPendingRequests).toHaveBeenCalledOnce();
    user.resolve({
      id: "old-user",
      name: "Old user",
      phoneNumber: "5511999999999",
    });
    expect(await loading).toBe("unauthorized");
    expect(store.getState().currentUser).toBeUndefined();
    expect(store.getState().isLoggingOut).toBe(true);
    logout.resolve();
    await leaving;
    expect(store.getState().isLoggingOut).toBe(false);
  });

  test("failed logout remains retryable without restoring feature data", async () => {
    const reset = vi.fn();
    container.register("ISessionRepository", {
      hasWebAccess: async () => true,
      async getCurrentUser() {
        return { id: "user", name: "User", phoneNumber: "5511999999999" };
      },
      async logout() {
        throw new ApiError("Unavailable", 503);
      },
      cancelPendingRequests() {},
    });
    const store = createSessionStore(reset);
    await expect(store.getState().logout()).rejects.toMatchObject({
      statusCode: 503,
    });
    expect(store.getState().isLoggingOut).toBe(false);
    expect(reset).toHaveBeenCalledOnce();
  });

  test("an API 401 resets every composed feature and ignores pending note writes", async () => {
    bootstrapAppContainer({
      onUnauthorized: useApp.getState().expireSession,
    });
    const pending = createDeferred<NoteDTO>();
    vi.spyOn(
      container.get("INoteRepository"),
      "createNote",
    ).mockReturnValueOnce(pending.promise);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 401 })),
    );
    useApp.setState({
      monthlyExpenseMonth: "2026-09",
      chatInput: "Private draft",
      currentUser: { id: "user", name: "User", phoneNumber: "5511999999999" },
    });
    const saving = useApp.getState().createNote("Private note");
    await useApp.getState().bootstrapTodos();
    pending.resolve({
      id: "note",
      name: "Private note",
      markdown: "",
      createdAt: "2026-09-13T00:00:00Z",
      updatedAt: "2026-09-13T00:00:00Z",
    });
    expect(await saving).toBeUndefined();
    expect(useApp.getState()).toMatchObject({
      isSessionExpired: true,
      currentUser: undefined,
      chatInput: "",
      chatMessages: [],
      notes: [],
      todos: [],
      monthlyExpenses: [],
      monthlyExpenseMonth: "",
      isRecording: false,
      isNoteSubmitting: false,
      cashFlowDashboard: { transactions: [], bankAccountStatuses: [] },
    });
  });

  test("asks for access again on every check until a signed-in screen confirms it", async () => {
    const hasWebAccess = vi.fn(async () => true);
    container.register("ISessionRepository", {
      hasWebAccess,
      getCurrentUser: vi.fn(),
      logout: vi.fn(async () => {}),
      cancelPendingRequests: vi.fn(),
    });
    const store = createSessionStore();
    await store.getState().hasWebAccess();
    await store.getState().hasWebAccess();
    expect(hasWebAccess).toHaveBeenCalledTimes(2);

    store.getState().confirmWebAccess();
    expect(await store.getState().hasWebAccess()).toBe(true);
    expect(hasWebAccess).toHaveBeenCalledTimes(2);
  });

  test.each(["expireSession", "logout"] as const)(
    "forgets the confirmed access on %s",
    async (leave) => {
      container.register("ISessionRepository", {
        hasWebAccess: async () => false,
        getCurrentUser: vi.fn(),
        logout: vi.fn(async () => {}),
        cancelPendingRequests: vi.fn(),
      });
      const store = createSessionStore();
      store.getState().confirmWebAccess();
      expect(await store.getState().hasWebAccess()).toBe(true);
      await store.getState()[leave]();
      expect(await store.getState().hasWebAccess()).toBe(false);
    },
  );
});
