import { container } from "~/client/shared/container";
import { ApiError } from "~/client/shared/error/ApiError";
import type { IConnectedAppRepository } from "~/modules/mcp/client/app/repositories/IConnectedAppRepository";
import {
  ConnectedAppErrorCode,
  createConnectedAppService,
} from "~/modules/mcp/client/app/services/ConnectedAppService";
import { createDeferred } from "~/tests/support/create-deferred";
import { createServiceStore } from "~/tests/support/create-service-store";

const claude = {
  clientId: "claude",
  name: "Claude",
  redirectHosts: ["claude.ai"],
  connectedAt: "2026-12-01T12:00:00.000Z",
  lastActiveAt: "2026-12-02T12:00:00.000Z",
};
const grok = { ...claude, clientId: "grok", name: "Grok" };

type Deferred = ReturnType<typeof createDeferred<void>>;

function createStore(overrides: Partial<IConnectedAppRepository> = {}) {
  const repository: IConnectedAppRepository = {
    listConnectedApps: vi.fn(async () => [claude, grok]),
    revokeConnectedApp: vi.fn(async () => {}),
    ...overrides,
  };
  container.register("IConnectedAppRepository", repository);
  return { repository, store: createServiceStore(createConnectedAppService) };
}

describe("ConnectedAppService", () => {
  test("lists the apps and drops the one it disconnects", async () => {
    const { store, repository } = createStore();
    expect(store.getState().connectedApps).toBeUndefined();
    await store.getState().loadConnectedApps();
    expect(store.getState().connectedApps).toEqual([claude, grok]);

    await store.getState().revokeConnectedApp("claude");
    expect(repository.revokeConnectedApp).toHaveBeenCalledWith("claude");
    expect(store.getState()).toMatchObject({
      connectedApps: [grok],
      isConnectedAppRevoking: false,
      connectedAppError: undefined,
    });
  });

  test("keeps an app on the list when disconnecting it fails", async () => {
    const { store } = createStore({
      revokeConnectedApp: vi.fn(async () => {
        throw new Error("offline");
      }),
    });
    await store.getState().loadConnectedApps();
    await store.getState().revokeConnectedApp("claude");
    expect(store.getState()).toMatchObject({
      connectedApps: [claude, grok],
      isConnectedAppRevoking: false,
      connectedAppError: ConnectedAppErrorCode.Revoking,
    });
  });

  test("tells a failed load apart from having no apps", async () => {
    const { store } = createStore({
      listConnectedApps: vi.fn(async () => {
        throw new ApiError("Service is currently unavailable.", 503);
      }),
    });
    await store.getState().loadConnectedApps();
    expect(store.getState().connectedApps).toBeUndefined();
    expect(store.getState().connectedAppError).toBeInstanceOf(ApiError);
  });

  test("does not bring back a disconnected app when an older load ends late", async () => {
    const late = createDeferred<(typeof claude)[]>();
    const listConnectedApps = vi
      .fn()
      .mockResolvedValueOnce([claude, grok])
      .mockReturnValueOnce(late.promise);
    const { store } = createStore({ listConnectedApps });
    await store.getState().loadConnectedApps();
    const reload = store.getState().loadConnectedApps();
    await store.getState().revokeConnectedApp("claude");
    late.resolve([claude, grok]);
    await reload;
    expect(store.getState().connectedApps).toEqual([grok]);
  });

  test.each([
    {
      ending: "works",
      finish: (revoke: Deferred) => revoke.resolve(),
      expected: { connectedApps: [grok], connectedAppError: undefined },
    },
    {
      ending: "fails",
      finish: (revoke: Deferred) => revoke.reject(new Error("offline")),
      expected: {
        connectedApps: [claude, grok],
        connectedAppError: ConnectedAppErrorCode.Revoking,
      },
    },
  ])(
    "finishes a disconnect that $ending after the list was loaded again",
    async ({ finish, expected }) => {
      const revoke = createDeferred<void>();
      const { store } = createStore({
        revokeConnectedApp: () => revoke.promise,
      });
      await store.getState().loadConnectedApps();
      const revoking = store.getState().revokeConnectedApp("claude");
      await store.getState().loadConnectedApps();
      expect(store.getState().isConnectedAppRevoking).toBe(true);
      finish(revoke);
      await revoking;
      expect(store.getState()).toMatchObject({
        ...expected,
        isConnectedAppRevoking: false,
      });
    },
  );

  test("leaves the next person's list alone when a disconnect ends after sign-out", async () => {
    const revoke = createDeferred<void>();
    const { store } = createStore({ revokeConnectedApp: () => revoke.promise });
    await store.getState().loadConnectedApps();
    const revoking = store.getState().revokeConnectedApp("claude");
    store.getState().resetConnectedApps();
    await store.getState().loadConnectedApps();
    revoke.resolve();
    await revoking;
    expect(store.getState().connectedApps).toEqual([claude, grok]);
  });

  test("forgets the apps of whoever signed out, even with a load in flight", async () => {
    const late = createDeferred<(typeof claude)[]>();
    const { store } = createStore({ listConnectedApps: () => late.promise });
    const load = store.getState().loadConnectedApps();
    store.getState().resetConnectedApps();
    late.resolve([claude]);
    await load;
    expect(store.getState().connectedApps).toBeUndefined();
  });
});
