import type { ApiClient } from "~/client/shared/app/gateways/ApiClient";
import type { IConnectedAppRepository } from "~/modules/mcp/client/app/repositories/IConnectedAppRepository";
import { connectedAppEndpoints } from "~/modules/mcp/contracts/http/connected-app-endpoints";

export class ApiConnectedAppRepository implements IConnectedAppRepository {
  constructor(private readonly client: ApiClient) {}

  async listConnectedApps() {
    const { apps } = await this.client.call(connectedAppEndpoints.list, {});
    return apps;
  }

  async revokeConnectedApp(clientId: string) {
    await this.client.call(connectedAppEndpoints.revoke, {
      params: { clientId },
    });
  }
}
