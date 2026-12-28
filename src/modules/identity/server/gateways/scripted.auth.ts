import {
  GoogleRedirectTarget,
  type GoogleTokensDTO,
  type GoogleUserInfoDTO,
} from "~/modules/identity/domain/google-auth";
import { GoogleAuthScopes } from "~/modules/identity/server/utils/google-auth-scopes";
import type { GoogleConfig } from "~/server/shared/config/config";
import { DeveloperException } from "~/server/shared/errors/application-errors";
import type { AuthGateway } from "./auth";

export class ScriptedAuthGateway implements AuthGateway {
  constructor(private readonly googleConfig: GoogleConfig) {}

  getAppLoginUrl(challenge: string): string {
    return new URL(`/g/${challenge}`, this.googleConfig.loginUri).toString();
  }

  createAuthorizationCodeUrl(
    state: string,
    redirectTarget: GoogleRedirectTarget,
  ): string {
    const redirectUri =
      redirectTarget === GoogleRedirectTarget.Web
        ? this.googleConfig.webRedirectUri || this.googleConfig.redirectUri
        : this.googleConfig.redirectUri;
    const params = new URLSearchParams({
      client_id: this.googleConfig.clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: Object.values(GoogleAuthScopes).join(" "),
      access_type: "offline",
      prompt: "consent",
      state,
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  async exchangeCodeForTokens(
    code: string,
    _redirectTarget: GoogleRedirectTarget,
  ): Promise<GoogleTokensDTO> {
    if (code !== "rightCode") {
      throw new DeveloperException(
        "[exchangeCodeForTokens]",
        "Wrong code testing variable!",
      );
    }
    return {
      accessToken: "ya29.a0ARrdaM9test_access_token_123456789",
      refreshToken: "1//0G_refresh_token_test_abcdefghijklmnopqrstuvwxyz",
      expiresInSeconds: 3600,
    };
  }

  async getUserInfo(_accessToken: string): Promise<GoogleUserInfoDTO> {
    return {
      email: "savegooglecredentials@example.com",
      name: "Save Google Credentials User",
    };
  }

  async refreshToken(
    accessToken: string,
    refreshToken: string,
  ): Promise<GoogleTokensDTO> {
    if (accessToken !== "ya29.a0ARrdaM9test_access_token_123456789") {
      throw new DeveloperException("[refreshToken]", "Wrong accessToken");
    }
    if (
      refreshToken !== "1//0G_refresh_token_test_abcdefghijklmnopqrstuvwxyz"
    ) {
      throw new DeveloperException("[refreshToken]", "Wrong refreshToken");
    }
    return {
      accessToken: "ya29.a0ARrdaM9refreshed_access_token_123456789",
      refreshToken: "1//0G_refresh_token_refreshed_abcdefghijklmnopqrstuvwxyz",
      expiresInSeconds: 3600,
    };
  }
}
