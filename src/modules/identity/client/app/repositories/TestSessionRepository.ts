import { mockDb } from "~/client/mock/db";
import type { ISessionRepository } from "~/modules/identity/client/app/repositories/ISessionRepository";

const SignedOutPaths = ["/login", "/not-registered"];

export class TestSessionRepository implements ISessionRepository {
  constructor(private readonly currentPath: () => string) {}

  async hasWebAccess() {
    return !SignedOutPaths.includes(this.currentPath());
  }

  async getCurrentUser() {
    return mockDb.user;
  }

  async logout() {}

  cancelPendingRequests() {}
}
