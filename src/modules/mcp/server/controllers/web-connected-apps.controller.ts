import { createFileRoute } from "@tanstack/react-router";
import { connectedAppEndpoints } from "~/modules/mcp/contracts/http/connected-app-endpoints";
import { toConnectedAppsResponse } from "~/modules/mcp/contracts/http/connected-app-mapper";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";
import { requireWebUser } from "~/server/shared/http/utils/web-user";

export const Route = createFileRoute("/api/v1/web/oauth/connected-apps")({
  server: {
    handlers: {
      GET: handle(connectedAppEndpoints.list, async ({ context }) => {
        const apps = await getServer().services.mcpOAuth.listConnectedApps(
          requireWebUser(context).id,
        );
        return toConnectedAppsResponse(apps);
      }),
    },
  },
});
