import type { ConnectedAppsResponseDTO } from "./connected-app";

export function toConnectedAppsResponse(
  apps: {
    idClient: string;
    name?: string;
    redirectUris: string[];
    connectedAt: Date;
    lastActiveAt: Date;
  }[],
): ConnectedAppsResponseDTO {
  return {
    apps: apps.map((app) => ({
      clientId: app.idClient,
      name: app.name,
      redirectHosts: [
        ...new Set(app.redirectUris.map((uri) => new URL(uri).host)),
      ],
      connectedAt: app.connectedAt.toISOString(),
      lastActiveAt: app.lastActiveAt.toISOString(),
    })),
  };
}
