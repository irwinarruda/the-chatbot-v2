import type { ConnectedAppDTO } from "~/modules/mcp/contracts/http/connected-app";

export interface IConnectedAppRepository {
  listConnectedApps(): Promise<ConnectedAppDTO[]>;
  revokeConnectedApp(clientId: string): Promise<void>;
}
