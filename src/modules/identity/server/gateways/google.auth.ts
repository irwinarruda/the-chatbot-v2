import { auth, oauth2 } from "@googleapis/oauth2";
import {
  GoogleRedirectTarget,
  type GoogleTokensDTO,
  type GoogleUserInfoDTO,
} from "~/modules/identity/domain/google-auth";
import { GoogleAuthScopes } from "~/modules/identity/server/utils/google-auth-scopes";
import type { GoogleConfig } from "~/server/shared/config/config";
import type { AuthGateway } from "./auth";

export class GoogleAuthGateway implements AuthGateway {
  private readonly loginUri: string;
  private readonly oauth2Client: InstanceType<typeof auth.OAuth2>;
  private readonly webOAuth2Client: InstanceType<typeof auth.OAuth2>;

  constructor(config: GoogleConfig) {
    this.loginUri = config.loginUri;
    this.oauth2Client = new auth.OAuth2(
      config.clientId,
      config.secretClientKey,
      config.redirectUri,
    );
    this.webOAuth2Client = new auth.OAuth2(
      config.clientId,
      config.secretClientKey,
      config.webRedirectUri || config.redirectUri,
    );
  }

  getAppLoginUrl(challenge: string): string {
    return new URL(`/g/${challenge}`, this.loginUri).toString();
  }

  createAuthorizationCodeUrl(
    state: string,
    redirectTarget: GoogleRedirectTarget,
  ): string {
    return this.getOAuth2Client(redirectTarget).generateAuthUrl({
      access_type: "offline",
      prompt: "consent",
      scope: Object.values(GoogleAuthScopes),
      state,
    });
  }

  async exchangeCodeForTokens(
    code: string,
    redirectTarget: GoogleRedirectTarget,
  ): Promise<GoogleTokensDTO> {
    const { tokens } =
      await this.getOAuth2Client(redirectTarget).getToken(code);
    if (!tokens.access_token) {
      throw new Error("Failed to obtain required tokens from Google");
    }
    return {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token ?? "",
      expiresInSeconds: secondsUntil(tokens.expiry_date),
    };
  }

  async getUserInfo(accessToken: string): Promise<GoogleUserInfoDTO> {
    this.oauth2Client.setCredentials({ access_token: accessToken });
    const userInfoClient = oauth2({ version: "v2", auth: this.oauth2Client });
    const { data } = await userInfoClient.userinfo.get();
    if (!data.name || !data.email) {
      throw new Error("Failed to obtain user info from Google");
    }
    return { name: data.name, email: data.email };
  }

  async refreshToken(
    accessToken: string,
    refreshToken: string,
  ): Promise<GoogleTokensDTO> {
    this.oauth2Client.setCredentials({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    const { credentials } = await this.oauth2Client.refreshAccessToken();
    if (!credentials.access_token) {
      throw new Error("Failed to refresh access token from Google");
    }
    return {
      accessToken: credentials.access_token,
      refreshToken,
      expiresInSeconds: secondsUntil(credentials.expiry_date),
    };
  }

  private getOAuth2Client(redirectTarget: GoogleRedirectTarget) {
    if (redirectTarget === GoogleRedirectTarget.Web)
      return this.webOAuth2Client;
    return this.oauth2Client;
  }
}

function secondsUntil(expiryDate?: number | null): number {
  if (!expiryDate) return 3600;
  return Math.floor((expiryDate - Date.now()) / 1000);
}
