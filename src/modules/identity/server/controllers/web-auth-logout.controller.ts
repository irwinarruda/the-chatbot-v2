import { createFileRoute } from "@tanstack/react-router";
import { sessionEndpoints } from "~/modules/identity/contracts/http/session-endpoints";
import { handle } from "~/server/shared/http/utils/handle";
import { okResponse } from "~/server/shared/http/utils/http";
import { deleteWebAuthCookie } from "~/server/shared/http/utils/web-auth-cookie";

export const Route = createFileRoute("/api/v1/web/auth/logout")({
  server: {
    handlers: {
      POST: handle(sessionEndpoints.logout, async ({ request }) => {
        const headers = new Headers();
        deleteWebAuthCookie(headers, request);
        return okResponse({ headers });
      }),
    },
  },
});
