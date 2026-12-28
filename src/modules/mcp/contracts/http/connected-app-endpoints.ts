import { z } from "zod";
import { defineEndpoint } from "~/shared/contracts/http/endpoint";
import { ConnectedAppsResponseDTO } from "./connected-app";

export const connectedAppEndpoints = {
  list: defineEndpoint({
    method: "GET",
    path: "/api/v1/web/oauth/connected-apps",
    result: ConnectedAppsResponseDTO,
  }),
  revoke: defineEndpoint({
    method: "DELETE",
    path: "/api/v1/web/oauth/connected-apps/$clientId",
    params: z.object({ clientId: z.string().uuid() }),
  }),
};
