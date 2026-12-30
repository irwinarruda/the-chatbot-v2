import { container } from "~/client/shared/container";
import { type ApiError, clientError } from "~/client/shared/error/ApiError";
import type { ServiceCreator } from "~/client/shared/stores/app";
import type {
  OAuthConsentDecision,
  OAuthConsentPromptResponseDTO,
} from "~/modules/mcp/contracts/http/oauth";

export const OAuthConsentErrorCode = {
  Loading: "loading",
  Deciding: "deciding",
} as const;
export type OAuthConsentErrorCode = ValueOf<typeof OAuthConsentErrorCode>;

export type OAuthConsentService = {
  consentPrompt?: OAuthConsentPromptResponseDTO;
  consentRedirectUrl?: string;
  isConsentLoading: boolean;
  isConsentDeciding: boolean;
  consentError?: OAuthConsentErrorCode | ApiError;
  loadConsent(authorizationQuery: string): Promise<void>;
  decideConsent(
    authorizationQuery: string,
    decision: OAuthConsentDecision,
  ): Promise<void>;
  resetConsent(): void;
};

const initialConsentState = {
  consentPrompt: undefined,
  consentRedirectUrl: undefined,
  isConsentLoading: true,
  isConsentDeciding: false,
  consentError: undefined,
};

export const createOAuthConsentService: ServiceCreator<OAuthConsentService> = (
  set,
  get,
) => {
  let generation = 0;
  return {
    ...initialConsentState,
    async loadConsent(authorizationQuery) {
      const request = ++generation;
      set(initialConsentState);
      try {
        const consentPrompt = await container
          .get("IOAuthConsentRepository")
          .getPrompt(authorizationQuery);
        if (request === generation) set({ consentPrompt });
      } catch (error) {
        if (request === generation)
          set({
            consentError: clientError(error, OAuthConsentErrorCode.Loading),
          });
      } finally {
        if (request === generation) set({ isConsentLoading: false });
      }
    },
    async decideConsent(authorizationQuery, decision) {
      const { isConsentDeciding, consentRedirectUrl } = get();
      if (isConsentDeciding || consentRedirectUrl) return;
      const request = generation;
      try {
        set({ isConsentDeciding: true, consentError: undefined });
        const { redirectUrl } = await container
          .get("IOAuthConsentRepository")
          .decide(authorizationQuery, decision);
        if (request !== generation) return;
        if (!_isWebUrl(redirectUrl)) throw new Error("Unsafe redirect");
        set({ consentRedirectUrl: redirectUrl });
      } catch (error) {
        if (request === generation)
          set({
            consentError: clientError(error, OAuthConsentErrorCode.Deciding),
          });
      } finally {
        const { consentRedirectUrl } = get();
        if (request === generation && !consentRedirectUrl)
          set({ isConsentDeciding: false });
      }
    },
    resetConsent() {
      generation += 1;
      set(initialConsentState);
    },
  };
};

function _isWebUrl(value: string) {
  if (!URL.canParse(value)) return false;
  const { protocol } = new URL(value);
  return protocol === "https:" || protocol === "http:";
}
