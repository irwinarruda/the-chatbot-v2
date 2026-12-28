import type { ApiClient } from "~/client/shared/app/gateways/ApiClient";
import type { IOAuthConsentRepository } from "~/modules/mcp/client/app/repositories/IOAuthConsentRepository";
import {
  OAUTH_CONSENT_API_PATH,
  type OAuthConsentDecision,
  OAuthConsentDecisionResponseDTO,
  OAuthConsentPromptResponseDTO,
} from "~/modules/mcp/contracts/http/oauth";

export class ApiOAuthConsentRepository implements IOAuthConsentRepository {
  constructor(private readonly client: ApiClient) {}

  async getPrompt(authorizationQuery: string) {
    const response = await this.client.request(
      `${OAUTH_CONSENT_API_PATH}?${new URLSearchParams(authorizationQuery)}`,
    );
    return OAuthConsentPromptResponseDTO.parse(await response.json());
  }

  async decide(authorizationQuery: string, decision: OAuthConsentDecision) {
    const response = await this.client.request(OAUTH_CONSENT_API_PATH, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...Object.fromEntries(new URLSearchParams(authorizationQuery)),
        decision,
      }),
    });
    return OAuthConsentDecisionResponseDTO.parse(await response.json());
  }
}
