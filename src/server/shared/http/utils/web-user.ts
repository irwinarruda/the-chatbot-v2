import type { User } from "~/modules/identity/domain/user";
import { UnauthorizedException } from "~/server/shared/errors/application-errors";

const PUBLIC_WEB_API_PATHS = new Set([
  "/api/v1/web/auth/login",
  "/api/v1/web/auth/logout",
  "/api/v1/web/auth/redirect",
]);

export interface WebAuthContext {
  webUser?: User;
}

type WebUser = User & { email: string };

export function requiresWebAuthentication(pathname: string): boolean {
  if (!pathname.startsWith("/api/v1/web/")) return false;
  return !PUBLIC_WEB_API_PATHS.has(pathname);
}

export function requireWebUser({ webUser }: WebAuthContext): WebUser {
  if (!isSignedIn(webUser)) {
    throw new UnauthorizedException(
      "Authentication required",
      "Please log in to continue.",
    );
  }
  return webUser;
}

function isSignedIn(user?: User): user is WebUser {
  return Boolean(user?.email);
}
