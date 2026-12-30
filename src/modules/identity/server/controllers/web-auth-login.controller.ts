import { createFileRoute } from "@tanstack/react-router";
import { normalizeWebLoginRedirect } from "~/modules/identity/contracts/http/web-login-navigation";
import { getServer } from "~/server/production";
import { redirectResponse } from "~/server/shared/http/utils/http";
import {
  createWebLoginState,
  setWebLoginCookies,
} from "~/server/shared/http/utils/web-login-cookie";

export const Route = createFileRoute("/api/v1/web/auth/login")({
  server: {
    handlers: {
      async GET({ request }) {
        const { searchParams } = new URL(request.url);
        const redirectTo = normalizeWebLoginRedirect(
          searchParams.get("redirect"),
        );
        const state = createWebLoginState();
        const { auth } = getServer().services;
        const result = await auth.handleWebGoogleLogin(state);
        const headers = new Headers();
        setWebLoginCookies(headers, request, state, redirectTo);
        return redirectResponse(result.url, { headers });
      },
    },
  },
});
