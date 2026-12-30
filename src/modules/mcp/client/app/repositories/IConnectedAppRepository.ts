import type { ConnectedAppDTO } from "~/modules/mcp/contracts/http/connected-app";

export type IConnectedAppRepository = {
  listConnectedApps(): Promise<ConnectedAppDTO[]>;
  revokeConnectedApp(clientId: string): Promise<void>;
};
