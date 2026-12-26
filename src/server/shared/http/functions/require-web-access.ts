import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { waitUntil } from "@vercel/functions";
import { WEB_LOGIN_PATHS } from "~/contracts/http/identity/web-login-navigation";
import { getServer } from "~/server/production";
import { UnauthorizedException } from "~/server/shared/errors/application-errors";
import { getWebAuthToken } from "~/server/shared/http/utils/web-auth-cookie";

export const requireWebAccess = createServerFn({ method: "GET" }).handler(
  async () => {
    const request = getRequest();
    const authService = getServer().services.auth;
    const token = getWebAuthToken(request) ?? "";
    try {
      if (!isShellPage(new URL(request.url).pathname)) {
        await authService.authenticateWebUser(token);
        return { ok: true as const };
      }
      await authService.verifyWebToken(token);
      const databaseWakeUp = authService.authenticateWebUser(token);
      waitUntil(databaseWakeUp.catch(() => undefined));
      return { ok: true as const };
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        return { ok: false as const };
      }
      throw error;
    }
  },
);

function isShellPage(pathname: string): boolean {
  if (pathname.startsWith("/cash-flow/")) return false;
  return WEB_LOGIN_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}
