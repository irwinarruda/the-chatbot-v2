import { mockDb } from "~/client/mock/db";
import type { IConnectedAppRepository } from "~/modules/mcp/client/app/repositories/IConnectedAppRepository";

export class TestConnectedAppRepository implements IConnectedAppRepository {
  async listConnectedApps() {
    return [...mockDb.connectedApps];
  }

  async revokeConnectedApp(clientId: string) {
    mockDb.connectedApps = mockDb.connectedApps.filter(
      (app) => app.clientId !== clientId,
    );
  }
}
