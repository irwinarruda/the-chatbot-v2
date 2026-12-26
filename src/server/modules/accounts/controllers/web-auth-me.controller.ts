import { createFileRoute } from "@tanstack/react-router";
import { toCurrentUserResponse } from "~/contracts/http/identity/identity-mapper";
import { Http } from "~/server/shared/http/utils/http";

export const Route = createFileRoute("/api/v1/web/auth/me")({
  server: {
    handlers: {
      async GET({ context }) {
        return Http.json(toCurrentUserResponse(context.webUser));
      },
    },
  },
});
