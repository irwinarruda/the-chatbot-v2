import { createFileRoute } from "@tanstack/react-router";
import { toAuthorizationServerMetadataResponse } from "~/modules/mcp/contracts/http/oauth-mapper";
import { corsPreflight, withCors } from "~/server/shared/http/utils/cors";
import { jsonResponse } from "~/server/shared/http/utils/http";
import { getPublicOrigin } from "~/server/shared/http/utils/public-origin";

export const Route = createFileRoute("/.well-known/oauth-authorization-server")(
  {
    server: {
      handlers: {
        OPTIONS: () => corsPreflight(),
        GET: ({ request }) =>
          withCors(
            jsonResponse(
              toAuthorizationServerMetadataResponse(getPublicOrigin(request)),
            ),
          ),
      },
    },
  },
);
