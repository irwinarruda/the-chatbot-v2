import { createMiddleware } from "@tanstack/react-start";
import { getServer } from "~/server/production";
import { getWebAuthToken } from "~/server/shared/http/utils/web-auth-cookie";
import {
  requiresWebAuthentication,
  type WebAuthContext,
} from "~/server/shared/http/utils/web-user";

export const authMiddleware = createMiddleware({
  type: "request",
}).server<WebAuthContext>(async ({ next, pathname, request }) => {
  if (!requiresWebAuthentication(pathname)) return next({ context: {} });
  const webUser = await getServer().services.auth.authenticateWebUser(
    getWebAuthToken(request) ?? "",
  );
  return next({ context: { webUser } });
});
