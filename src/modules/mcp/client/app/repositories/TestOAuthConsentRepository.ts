import { mockDb } from "~/client/mock/db";
import type { IOAuthConsentRepository } from "~/modules/mcp/client/app/repositories/IOAuthConsentRepository";

export class TestOAuthConsentRepository implements IOAuthConsentRepository {
  async getPrompt(authorizationQuery: string) {
    const redirectUri = new URLSearchParams(authorizationQuery).get(
      "redirect_uri",
    );
    return {
      clientName: "Cursor",
      redirectHost: new URL(redirectUri ?? "https://cursor.com").host,
      userEmail: mockDb.user.email ?? "demo@thechatbot.app",
    };
  }

  async decide() {
    return { redirectUrl: `${window.location.origin}/` };
  }
}
