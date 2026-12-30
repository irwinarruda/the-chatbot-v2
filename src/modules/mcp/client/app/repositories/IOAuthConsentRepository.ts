import type {
  OAuthConsentDecision,
  OAuthConsentDecisionResponseDTO,
  OAuthConsentPromptResponseDTO,
} from "~/modules/mcp/contracts/http/oauth";

export type IOAuthConsentRepository = {
  getPrompt(authorizationQuery: string): Promise<OAuthConsentPromptResponseDTO>;
  decide(
    authorizationQuery: string,
    decision: OAuthConsentDecision,
  ): Promise<OAuthConsentDecisionResponseDTO>;
};
