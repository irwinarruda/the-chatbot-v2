import { createMiddleware, createStart } from "@tanstack/react-start";
import type { User } from "~/modules/identity/domain/user";
import { resolvePrefs } from "~/shared/contracts/http/prefs-cookie";

export const ServerPathPrefixes = ["/api/", "/g/", "/.well-known/"];

interface WebAuthContext {
  webUser?: User;
}

const prefsMiddleware = createMiddleware({ type: "request" }).server(
  async ({ next, request }) => {
    const cookieHeader = request.headers.get("cookie") ?? "";
    return next({ context: { prefs: resolvePrefs(cookieHeader) } });
  },
);

const noBackendMiddleware = createMiddleware({
  type: "request",
}).server<WebAuthContext>(async ({ next, pathname }) => {
  if (!isServerPath(pathname)) {
    return next({ context: {} });
  }
  throw Response.json(
    { message: `Mock mode has no backend: ${pathname}` },
    { status: 501 },
  );
});

export function isServerPath(pathname: string) {
  return ServerPathPrefixes.some((prefix) => pathname.startsWith(prefix));
}

export const startInstance = createStart(() => ({
  requestMiddleware: [prefsMiddleware, noBackendMiddleware],
}));
