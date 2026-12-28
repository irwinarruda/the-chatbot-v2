import { User } from "~/modules/identity/domain/user";
import { UnauthorizedException } from "~/server/shared/errors/application-errors";
import { requireWebAccess } from "~/server/shared/http/functions/require-web-access";
import { authMiddleware } from "~/server/shared/http/middleware/auth";
import { createDeferred } from "~/tests/support/create-deferred";
import { orquestrator } from "~/tests/support/orchestrator";

const runtime = vi.hoisted(() => ({
  request: new Request("http://localhost/"),
  background: [] as Promise<unknown>[],
}));

vi.mock("@tanstack/react-start", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-start")>()),
  createServerFn: () => ({ handler: (handler: unknown) => handler }),
}));
vi.mock("@tanstack/react-start/server", () => ({
  getRequest: () => runtime.request,
}));
vi.mock("@vercel/functions", () => ({
  waitUntil: (promise: Promise<unknown>) => runtime.background.push(promise),
}));
vi.mock("~/server/production", () => ({
  getServer: () => ({ services: { auth: orquestrator.authService } }),
}));

const ShellPages = [
  "/chat",
  "/todo?due=all",
  "/todo/6f0c",
  "/notes",
  "/artifacts",
  "/cash-flow",
  "/bills",
];
const StrictPages = [
  "/login?redirect=%2Ftodo",
  "/not-registered",
  "/oauth/authorize?client_id=grok",
  "/cash-flow/connect",
  "/cash-flow/%63onnect",
  "/_serverFn/require-web-access",
];
const StaleUsers = {
  deactivated: (id: string) =>
    orquestrator.database
      .sql`UPDATE users SET is_inactive = true WHERE id = ${id}`,
  deleted: (id: string) =>
    orquestrator.database.sql`DELETE FROM users WHERE id = ${id}`,
  "renamed by email": (id: string) =>
    orquestrator.database
      .sql`UPDATE users SET email = 'new@example.com' WHERE id = ${id}`,
};

function requestFor(path: string, token: string) {
  return new Request(`http://localhost${path}`, {
    headers: { cookie: `web_auth_token=${token}` },
  });
}

function openPage(path: string, token: string) {
  runtime.request = requestFor(path, token);
  return requireWebAccess();
}

async function callApi(token: string) {
  const authenticate = authMiddleware.options.server;
  if (!authenticate) throw new Error("The middleware has no server handler");
  return authenticate({
    next: async (result: unknown) => result,
    pathname: "/api/v1/web/auth/me",
    request: requestFor("/api/v1/web/auth/me", token),
  } as unknown as Parameters<typeof authenticate>[0]);
}

async function signIn() {
  await orquestrator.clearDatabase();
  const user = new User("Irwin Arruda", "5511984444444", "user@example.com");
  await orquestrator.userRepository.create(user);
  return { user, token: await orquestrator.authService.createWebToken(user) };
}

describe("requireWebAccess", () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    await Promise.all(runtime.background.splice(0));
  });

  test("opens an app page while the database is still waking up", async () => {
    const { user, token } = await signIn();
    const database = createDeferred<User>();
    vi.spyOn(orquestrator.authService, "getUserById").mockReturnValue(
      database.promise,
    );
    for (const page of ShellPages) {
      expect(await openPage(page, token)).toEqual({ ok: true });
    }
    expect(runtime.background).toHaveLength(ShellPages.length);
    database.resolve(user);
  });

  test("keeps a failed wake-up query away from the page and the process", async () => {
    const { token } = await signIn();
    vi.spyOn(orquestrator.authService, "getUserById").mockRejectedValue(
      new Error("connection closed"),
    );
    expect(await openPage("/todo", token)).toEqual({ ok: true });
    await expect(Promise.all(runtime.background)).resolves.toEqual([undefined]);
  });

  test("refuses every page without a valid token and leaves the database asleep", async () => {
    const { token } = await signIn();
    const getUserById = vi.spyOn(orquestrator.authService, "getUserById");
    for (const badToken of ["", "not-a-jwt", `${token}x`]) {
      for (const page of [...ShellPages, ...StrictPages]) {
        expect(await openPage(page, badToken)).toEqual({ ok: false });
      }
    }
    expect(getUserById).not.toHaveBeenCalled();
  });

  test.each(Object.entries(StaleUsers))(
    "gives a %s user no data and no way back from login",
    async (_name, change) => {
      const { user, token } = await signIn();
      for (const page of StrictPages) {
        expect(await openPage(page, token)).toEqual({ ok: true });
      }
      await expect(callApi(token)).resolves.toBeDefined();

      await change(user.id);

      await expect(callApi(token)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      for (const page of StrictPages) {
        expect(await openPage(page, token)).toEqual({ ok: false });
      }
    },
  );
});
