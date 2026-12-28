import { mockDb } from "~/client/mock/db";
import type { IOAuthConsentRepository } from "~/modules/mcp/client/app/repositories/IOAuthConsentRepository";

export class TestOAuthConsentRepository implements IOAuthConsentRepository {
  async getPrompt() {
    return {
      clientName: "Cursor",
      redirectHost: "cursor.com",
      userEmail: mockDb.user.email ?? "demo@thechatbot.app",
    };
  }

  async decide() {
    return { redirectUrl: `${window.location.origin}/` };
  }
}
