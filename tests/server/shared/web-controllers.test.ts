/// <reference types="vite/client" />
import { UnauthorizedException } from "~/server/shared/errors/application-errors";
import type { RouteRequest } from "~/server/shared/http/utils/handle";
import { requiresWebAuthentication } from "~/server/shared/http/utils/web-user";
import { resolvePrefs } from "~/shared/contracts/http/prefs-cookie";

vi.mock("~/server/production", () => ({
  getServer() {
    throw new Error("A visitor's request reached the services");
  },
}));

type Handler = (route: RouteRequest) => Promise<Response>;

interface Controller {
  Route: { options: { server: { handlers: Record<string, Handler> } } };
}

const sources = import.meta.glob<string>(
  "~/modules/*/server/controllers/*.controller.ts",
  { eager: true, query: "?raw", import: "default" },
);
const controllers = import.meta.glob<Controller>(
  "~/modules/*/server/controllers/*.controller.ts",
);

const guarded = Object.entries(sources).flatMap(([file, source]) => {
  const path = source.match(/createFileRoute\(\s*"([^"]+)"/)?.[1] ?? "";
  return requiresWebAuthentication(path) ? [{ file, path }] : [];
});

describe("web controllers", () => {
  test("are all found", () => {
    expect(guarded.length).toBeGreaterThan(25);
  });

  test.each(guarded)(
    "$path turns away a request that carries no signed-in user",
    async ({ file, path }) => {
      const { Route } = await controllers[file]();
      const handlers = Object.entries(Route.options.server.handlers);
      expect(handlers).not.toEqual([]);
      for (const [method, handler] of handlers) {
        const request = new Request(`http://localhost:3000${path}`, {
          method,
          body: method === "GET" ? undefined : "{",
        });
        await expect(
          handler({
            request,
            params: {},
            context: { prefs: resolvePrefs("") },
          }),
          `${method} ${path}`,
        ).rejects.toBeInstanceOf(UnauthorizedException);
      }
    },
  );
});
