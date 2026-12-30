import type {
  GoogleRedirectTarget,
  GoogleTokensDTO,
  GoogleUserInfoDTO,
} from "~/modules/identity/domain/google-auth";

export type AuthGateway = {
  getAppLoginUrl(challenge: string): string;
  createAuthorizationCodeUrl(
    state: string,
    redirectTarget: GoogleRedirectTarget,
  ): string;
  exchangeCodeForTokens(
    code: string,
    redirectTarget: GoogleRedirectTarget,
  ): Promise<GoogleTokensDTO>;
  getUserInfo(accessToken: string): Promise<GoogleUserInfoDTO>;
  refreshToken(
    accessToken: string,
    refreshToken: string,
  ): Promise<GoogleTokensDTO>;
};
