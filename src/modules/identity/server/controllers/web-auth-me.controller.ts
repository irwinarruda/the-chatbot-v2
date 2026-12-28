import { createFileRoute } from "@tanstack/react-router";
import { CurrentUserResponseDTO } from "~/modules/identity/contracts/http/identity";
import { sessionEndpoints } from "~/modules/identity/contracts/http/session-endpoints";
import { handle } from "~/server/shared/http/utils/handle";
import { requireWebUser } from "~/server/shared/http/utils/web-user";

export const Route = createFileRoute("/api/v1/web/auth/me")({
  server: {
    handlers: {
      GET: handle(sessionEndpoints.getCurrentUser, async ({ context }) =>
        CurrentUserResponseDTO.parse(requireWebUser(context).toJSON()),
      ),
    },
  },
});
