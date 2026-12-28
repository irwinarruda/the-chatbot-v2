import { createFileRoute } from "@tanstack/react-router";
import { connectedAppEndpoints } from "~/modules/mcp/contracts/http/connected-app-endpoints";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";
import { requireWebUser } from "~/server/shared/http/utils/web-user";

export const Route = createFileRoute(
  "/api/v1/web/oauth/connected-apps/$clientId",
)({
  server: {
    handlers: {
      DELETE: handle(
        connectedAppEndpoints.revoke,
        async ({ params, context }) => {
          await getServer().services.mcpOAuth.revokeConnectedApp(
            requireWebUser(context).id,
            params.clientId,
          );
        },
      ),
    },
  },
});
