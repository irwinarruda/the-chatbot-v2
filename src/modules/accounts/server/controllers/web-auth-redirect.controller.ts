import { createFileRoute } from "@tanstack/react-router";
import { getServer } from "~/server/production";
import { redirectResponse } from "~/server/shared/http/utils/http";
import {
  deleteWebAuthCookie,
  setWebAuthCookie,
} from "~/server/shared/http/utils/web-auth-cookie";
import {
  deleteWebLoginCookies,
  getWebLoginRedirect,
  hasValidWebLoginState,
} from "~/server/shared/http/utils/web-login-cookie";

export const Route = createFileRoute("/api/v1/web/auth/redirect")({
  server: {
    handlers: {
      async GET({ request }) {
        const accounts = getServer().services.accounts;
        const { searchParams } = new URL(request.url);
        const code = searchParams.get("code") ?? "";
        const state = searchParams.get("state") ?? "";
        if (!hasValidWebLoginState(request, state))
          return refuseSignIn(request, "/login");
        let token = "";
        try {
          token = await accounts.completeWebGoogleSignIn(code);
        } catch {
          return refuseSignIn(request, "/not-registered");
        }
        const headers = new Headers();
        setWebAuthCookie(headers, request, token);
        deleteWebLoginCookies(headers, request);
        const pageUrl = new URL(getWebLoginRedirect(request), request.url);
        return redirectResponse(pageUrl.href, { headers });
      },
    },
  },
});

function refuseSignIn(request: Request, page: string): Response {
  const headers = new Headers();
  deleteWebAuthCookie(headers, request);
  deleteWebLoginCookies(headers, request);
  const pageUrl = new URL(page, request.url);
  pageUrl.searchParams.set("redirect", getWebLoginRedirect(request));
  return redirectResponse(pageUrl.href, { headers });
}
