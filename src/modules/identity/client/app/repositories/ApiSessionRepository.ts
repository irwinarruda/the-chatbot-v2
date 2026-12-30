import type { ApiClient } from "~/client/shared/app/gateways/ApiClient";
import { sessionEndpoints } from "~/modules/identity/contracts/http/session-endpoints";
import { requireWebAccess } from "~/server/shared/http/functions/require-web-access";
import type { ISessionRepository } from "./ISessionRepository";

export class ApiSessionRepository implements ISessionRepository {
  constructor(private readonly client: ApiClient) {}

  async hasWebAccess() {
    const access = await requireWebAccess();
    return access.ok;
  }

  async getCurrentUser() {
    return this.client.call(sessionEndpoints.getCurrentUser, {});
  }

  async logout() {
    await this.client.call(sessionEndpoints.logout, {});
  }

  cancelPendingRequests() {
    this.client.cancelPendingRequests();
  }
}
