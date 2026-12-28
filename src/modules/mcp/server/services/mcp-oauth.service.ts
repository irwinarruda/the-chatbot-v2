import { v4 as uuidv4 } from "uuid";
import type { User } from "~/modules/identity/domain/user";
import type { AuthService } from "~/modules/identity/server/services/auth.service";
import { createSecret } from "~/modules/identity/server/utils/secrets";
import {
  type OAuthAuthorizationRequestDTO,
  type OAuthClientRegistrationRequestDTO,
  OAuthErrorCode,
  type OAuthTokenRequestDTO,
} from "~/modules/mcp/contracts/http/oauth";
import { MAX_CONNECTION_DAYS } from "~/modules/mcp/domain/oauth-connection";
import type {
  McpConnectedApp,
  McpOAuthClient,
  McpOAuthGrant,
  McpOAuthRefreshGrant,
  McpOAuthRepository,
} from "~/modules/mcp/server/repositories/mcp-oauth.repository";
import { isPkceVerifierValid } from "~/modules/mcp/server/utils/oauth-pkce";
import type {
  DatabaseGateway,
  DatabaseGatewaySql,
} from "~/server/shared/database/database";
import { AppError } from "~/server/shared/errors/application-errors";

const CODE_TTL_MS = 10 * 60 * 1000;
const ACCESS_TOKEN_TTL_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const REFRESH_TOKEN_TTL_MS = 30 * DAY_MS;
const FAMILY_TTL_MS = MAX_CONNECTION_DAYS * DAY_MS;
const UNUSABLE_GRANT_MESSAGE = "The grant is invalid, expired or already used.";

export class OAuthException extends AppError {
  constructor(
    readonly error: OAuthErrorCode,
    message: string,
  ) {
    super(message, "Start the connection again.", "OAuthException", 400);
  }
}

export interface McpAuthorizationPrompt {
  client: McpOAuthClient;
  user?: User;
}

export interface McpIssuedTokens {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
}

export class McpOAuthService {
  constructor(
    private readonly database: DatabaseGateway,
    private readonly oauth: McpOAuthRepository,
    private readonly auth: AuthService,
    private readonly clock: () => Date,
  ) {}

  async registerClient(
    dto: OAuthClientRegistrationRequestDTO,
  ): Promise<McpOAuthClient> {
    const client: McpOAuthClient = {
      id: uuidv4(),
      name: dto.client_name,
      redirectUris: dto.redirect_uris,
      createdAt: this.clock(),
    };
    await this.oauth.createClient(client);
    return client;
  }

  async prepareAuthorization(
    request: OAuthAuthorizationRequestDTO,
    webAuthToken?: string,
  ): Promise<McpAuthorizationPrompt> {
    const client = await this.requireClientRedirect(request);
    if (!webAuthToken) return { client };
    try {
      return {
        client,
        user: await this.auth.authenticateWebUser(webAuthToken),
      };
    } catch {
      return { client };
    }
  }

  async approveAuthorization(
    idUser: string,
    request: OAuthAuthorizationRequestDTO,
  ): Promise<string> {
    await this.requireClientRedirect(request);
    const code = createSecret("tcc_");
    const now = this.clock();
    await this.oauth.createCode(
      code,
      {
        idClient: request.client_id,
        idUser,
        redirectUri: request.redirect_uri,
        codeChallenge: request.code_challenge,
        expiresAt: new Date(now.getTime() + CODE_TTL_MS),
      },
      now,
    );
    return buildRedirect(request, { code });
  }

  async denyAuthorization(
    request: OAuthAuthorizationRequestDTO,
  ): Promise<string> {
    await this.requireClientRedirect(request);
    return buildRedirect(request, { error: OAuthErrorCode.AccessDenied });
  }

  async exchangeToken(dto: OAuthTokenRequestDTO): Promise<McpIssuedTokens> {
    if (dto.grant_type === "refresh_token") {
      return this.rotateRefreshToken(dto.refresh_token, dto.client_id);
    }
    const outcome = await this.database.transaction(async (sql) => {
      const code = await this.oauth.consumeCode(dto.code, sql);
      try {
        this.requireLiveGrant(code, dto.client_id);
        assertGrant(
          !dto.redirect_uri || dto.redirect_uri === code.redirectUri,
          "The redirect URI does not match the authorization request.",
        );
        assertGrant(
          isPkceVerifierValid(dto.code_verifier, code.codeChallenge),
          "The code verifier does not match the code challenge.",
        );
      } catch (error) {
        if (error instanceof OAuthException) return { refusal: error };
        throw error;
      }
      const tokens = await this.issueTokens(
        {
          idClient: dto.client_id,
          idUser: code.idUser,
          idFamily: uuidv4(),
          familyCreatedAt: this.clock(),
        },
        sql,
      );
      return { tokens };
    });
    if (outcome.refusal) throw outcome.refusal;
    return outcome.tokens;
  }

  async findUserIdByAccessToken(token: string): Promise<string | undefined> {
    const grant = await this.oauth.getAccessToken(token);
    if (!grant || grant.expiresAt <= this.clock()) return undefined;
    return grant.idUser;
  }

  async listConnectedApps(idUser: string): Promise<McpConnectedApp[]> {
    return this.oauth.listConnectedApps(idUser, this.clock());
  }

  async revokeConnectedApp(idUser: string, idClient: string): Promise<void> {
    await this.database.transaction(async (sql) => {
      await this.oauth.deleteClientCodes(idUser, idClient, sql);
      await this.oauth.lockClientFamilies(idUser, idClient, sql);
      await this.oauth.deleteClientTokens(idUser, idClient, sql);
    });
  }

  private async rotateRefreshToken(
    refreshToken: string,
    idClient: string,
  ): Promise<McpIssuedTokens> {
    const tokens = await this.database.transaction(async (sql) => {
      const now = this.clock();
      const idFamily = await this.oauth.lockRefreshTokenFamily(
        refreshToken,
        sql,
      );
      if (!idFamily) return undefined;
      const grant = await this.oauth.claimRefreshToken(refreshToken, now, sql);
      if (!grant) {
        await this.oauth.deleteFamily(idFamily, sql);
        return undefined;
      }
      this.requireLiveGrant(grant, idClient);
      await this.oauth.deleteExpiredFamilyTokensExceptFirst(
        grant.idFamily,
        now,
        sql,
      );
      return this.issueTokens(grant, sql);
    });
    assertGrant(tokens, UNUSABLE_GRANT_MESSAGE);
    return tokens;
  }

  private async issueTokens(
    {
      idClient,
      idUser,
      idFamily,
      familyCreatedAt,
    }: Omit<McpOAuthRefreshGrant, "expiresAt">,
    sql: DatabaseGatewaySql,
  ): Promise<McpIssuedTokens> {
    const now = this.clock();
    const familyLifeMs =
      familyCreatedAt.getTime() + FAMILY_TTL_MS - now.getTime();
    assertGrant(familyLifeMs > 0, UNUSABLE_GRANT_MESSAGE);
    const accessLifeMs = Math.min(ACCESS_TOKEN_TTL_MS, familyLifeMs);
    const refreshLifeMs = Math.min(REFRESH_TOKEN_TTL_MS, familyLifeMs);
    const accessToken = createSecret("tcm_");
    const refreshToken = createSecret("tcr_");
    await this.oauth.createTokenPair(
      {
        idClient,
        idUser,
        idFamily,
        accessToken,
        accessExpiresAt: new Date(now.getTime() + accessLifeMs),
        refreshToken,
        refreshExpiresAt: new Date(now.getTime() + refreshLifeMs),
        createdAt: now,
      },
      sql,
    );
    return {
      accessToken,
      refreshToken,
      expiresInSeconds: Math.ceil(accessLifeMs / 1000),
    };
  }

  private requireLiveGrant<T extends McpOAuthGrant>(
    grant: T | undefined,
    idClient: string,
  ): asserts grant is T {
    assertGrant(
      grant && grant.expiresAt > this.clock(),
      UNUSABLE_GRANT_MESSAGE,
    );
    assertGrant(
      grant.idClient === idClient,
      "The grant was issued to another client.",
    );
  }

  private async requireClientRedirect(
    request: OAuthAuthorizationRequestDTO,
  ): Promise<McpOAuthClient> {
    const client = await this.oauth.getClient(request.client_id);
    if (!client) {
      throw new OAuthException(
        OAuthErrorCode.InvalidClient,
        "This application is not registered. Remove the connector and add it again.",
      );
    }
    if (!client.redirectUris.includes(request.redirect_uri)) {
      throw new OAuthException(
        OAuthErrorCode.InvalidRequest,
        "The return address is not registered for this application.",
      );
    }
    return client;
  }
}

function assertGrant(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new OAuthException(OAuthErrorCode.InvalidGrant, message);
  }
}

function buildRedirect(
  request: OAuthAuthorizationRequestDTO,
  params: Record<string, string>,
): string {
  const url = new URL(request.redirect_uri);
  for (const [name, value] of Object.entries(params)) {
    url.searchParams.set(name, value);
  }
  if (request.state !== undefined) url.searchParams.set("state", request.state);
  return url.href;
}
