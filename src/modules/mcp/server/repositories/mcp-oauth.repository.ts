import { hashSecret } from "~/modules/identity/server/utils/secrets";
import type {
  DatabaseGateway,
  DatabaseGatewaySql,
} from "~/server/shared/database/database";

export interface McpOAuthClient {
  id: string;
  name?: string;
  redirectUris: string[];
  createdAt: Date;
}

export interface McpOAuthGrant {
  idClient: string;
  idUser: string;
  expiresAt: Date;
}

export interface McpOAuthCode extends McpOAuthGrant {
  redirectUri: string;
  codeChallenge: string;
}

export interface McpOAuthRefreshGrant extends McpOAuthGrant {
  idFamily: string;
  familyCreatedAt: Date;
}

export interface McpConnectedApp {
  idClient: string;
  name?: string;
  redirectUris: string[];
  connectedAt: Date;
  lastActiveAt: Date;
}

export interface McpOAuthTokenPair {
  idClient: string;
  idUser: string;
  idFamily: string;
  accessToken: string;
  accessExpiresAt: Date;
  refreshToken: string;
  refreshExpiresAt: Date;
  createdAt: Date;
}

export class McpOAuthRepository {
  constructor(private readonly database: DatabaseGateway) {}

  async createClient(client: McpOAuthClient): Promise<void> {
    await this.database.sql`
      INSERT INTO mcp_oauth_clients (id, name, redirect_uris, created_at)
      VALUES (
        ${client.id},
        ${client.name ?? null},
        ${client.redirectUris},
        ${client.createdAt}
      )
    `;
  }

  async getClient(id: string): Promise<McpOAuthClient | undefined> {
    const rows = await this.database.sql<DbMcpOAuthClient[]>`
      SELECT id, name, redirect_uris, created_at
      FROM mcp_oauth_clients
      WHERE id = ${id}
    `;
    return rows.map(toClient)[0];
  }

  async createCode(
    code: string,
    grant: McpOAuthCode,
    createdAt: Date,
  ): Promise<void> {
    await this.database.sql`
      INSERT INTO mcp_oauth_codes (
        code_hash,
        id_client,
        id_user,
        redirect_uri,
        code_challenge,
        expires_at,
        created_at
      )
      VALUES (
        ${hashSecret(code)},
        ${grant.idClient},
        ${grant.idUser},
        ${grant.redirectUri},
        ${grant.codeChallenge},
        ${grant.expiresAt},
        ${createdAt}
      )
    `;
  }

  async consumeCode(
    code: string,
    sql: DatabaseGatewaySql,
  ): Promise<McpOAuthCode | undefined> {
    const rows = await sql<DbMcpOAuthCode[]>`
      DELETE FROM mcp_oauth_codes
      WHERE code_hash = ${hashSecret(code)}
      RETURNING id_client, id_user, redirect_uri, code_challenge, expires_at
    `;
    return rows.map(toCode)[0];
  }

  async createTokenPair(
    pair: McpOAuthTokenPair,
    sql: DatabaseGatewaySql,
  ): Promise<void> {
    await sql`
      INSERT INTO mcp_oauth_tokens (
        token_hash,
        kind,
        id_client,
        id_user,
        id_family,
        expires_at,
        created_at
      )
      VALUES
        (
          ${hashSecret(pair.accessToken)},
          'access',
          ${pair.idClient},
          ${pair.idUser},
          ${pair.idFamily},
          ${pair.accessExpiresAt},
          ${pair.createdAt}
        ),
        (
          ${hashSecret(pair.refreshToken)},
          'refresh',
          ${pair.idClient},
          ${pair.idUser},
          ${pair.idFamily},
          ${pair.refreshExpiresAt},
          ${pair.createdAt}
        )
    `;
  }

  async claimRefreshToken(
    token: string,
    usedAt: Date,
    sql: DatabaseGatewaySql,
  ): Promise<McpOAuthRefreshGrant | undefined> {
    const rows = await sql<DbMcpOAuthRefreshGrant[]>`
      UPDATE mcp_oauth_tokens
      SET used_at = ${usedAt}
      WHERE token_hash = ${hashSecret(token)}
        AND kind = 'refresh'
        AND used_at IS NULL
      RETURNING id_client, id_user, id_family, expires_at, (
        SELECT MIN(family.created_at)
        FROM mcp_oauth_tokens AS family
        WHERE family.id_family = mcp_oauth_tokens.id_family
      ) AS family_created_at
    `;
    return rows.map(toRefreshGrant)[0];
  }

  async lockRefreshTokenFamily(
    token: string,
    sql: DatabaseGatewaySql,
  ): Promise<string | undefined> {
    const rows = await sql<{ id_family: string }[]>`
      SELECT id_family
      FROM mcp_oauth_tokens
      WHERE token_hash = ${hashSecret(token)} AND kind = 'refresh'
    `;
    const idFamily = rows[0]?.id_family;
    if (idFamily) {
      await sql`SELECT pg_advisory_xact_lock(hashtextextended(${idFamily}::text, 0))`;
    }
    return idFamily;
  }

  async deleteFamily(idFamily: string, sql: DatabaseGatewaySql): Promise<void> {
    await sql`
      DELETE FROM mcp_oauth_tokens
      WHERE id_family = ${idFamily}
    `;
  }

  async deleteExpiredFamilyTokensExceptFirst(
    idFamily: string,
    now: Date,
    sql: DatabaseGatewaySql,
  ): Promise<void> {
    await sql`
      DELETE FROM mcp_oauth_tokens
      WHERE id_family = ${idFamily}
        AND expires_at <= ${now}
        AND token_hash <> (
          SELECT token_hash
          FROM mcp_oauth_tokens
          WHERE id_family = ${idFamily} AND kind = 'refresh'
          ORDER BY created_at
          LIMIT 1
        )
    `;
  }

  async listConnectedApps(
    idUser: string,
    now: Date,
  ): Promise<McpConnectedApp[]> {
    const rows = await this.database.sql<DbMcpConnectedApp[]>`
      SELECT
        clients.id,
        clients.name,
        clients.redirect_uris,
        MAX(families.approved_at) AS connected_at,
        MAX(families.renewed_at) AS last_active_at
      FROM (
        SELECT
          id_client,
          MIN(created_at) AS approved_at,
          MAX(created_at) AS renewed_at
        FROM mcp_oauth_tokens
        WHERE id_user = ${idUser}
        GROUP BY id_family, id_client
        HAVING BOOL_OR(expires_at > ${now} AND used_at IS NULL)
      ) AS families
      JOIN mcp_oauth_clients AS clients ON clients.id = families.id_client
      GROUP BY clients.id
      ORDER BY last_active_at DESC
    `;
    return rows.map(toConnectedApp);
  }

  async lockClientFamilies(
    idUser: string,
    idClient: string,
    sql: DatabaseGatewaySql,
  ): Promise<void> {
    await sql`
      SELECT pg_advisory_xact_lock(hashtextextended(id_family::text, 0))
      FROM (
        SELECT DISTINCT id_family
        FROM mcp_oauth_tokens
        WHERE id_user = ${idUser} AND id_client = ${idClient}
        ORDER BY id_family
      ) AS families
    `;
  }

  async deleteClientCodes(
    idUser: string,
    idClient: string,
    sql: DatabaseGatewaySql,
  ): Promise<void> {
    await sql`
      DELETE FROM mcp_oauth_codes
      WHERE id_user = ${idUser} AND id_client = ${idClient}
    `;
  }

  async deleteClientTokens(
    idUser: string,
    idClient: string,
    sql: DatabaseGatewaySql,
  ): Promise<void> {
    await sql`
      DELETE FROM mcp_oauth_tokens
      WHERE id_user = ${idUser} AND id_client = ${idClient}
    `;
  }

  async getAccessToken(token: string): Promise<McpOAuthGrant | undefined> {
    const rows = await this.database.sql<DbMcpOAuthGrant[]>`
      SELECT id_client, id_user, expires_at
      FROM mcp_oauth_tokens
      WHERE token_hash = ${hashSecret(token)} AND kind = 'access'
    `;
    return rows.map(toGrant)[0];
  }
}

function toClient(row: DbMcpOAuthClient): McpOAuthClient {
  return {
    id: row.id,
    name: row.name ?? undefined,
    redirectUris: row.redirect_uris,
    createdAt: row.created_at,
  };
}

function toGrant(row: DbMcpOAuthGrant): McpOAuthGrant {
  return {
    idClient: row.id_client,
    idUser: row.id_user,
    expiresAt: row.expires_at,
  };
}

function toCode(row: DbMcpOAuthCode): McpOAuthCode {
  return {
    ...toGrant(row),
    redirectUri: row.redirect_uri,
    codeChallenge: row.code_challenge,
  };
}

function toRefreshGrant(row: DbMcpOAuthRefreshGrant): McpOAuthRefreshGrant {
  return {
    ...toGrant(row),
    idFamily: row.id_family,
    familyCreatedAt: row.family_created_at,
  };
}

function toConnectedApp(row: DbMcpConnectedApp): McpConnectedApp {
  return {
    idClient: row.id,
    name: row.name ?? undefined,
    redirectUris: row.redirect_uris,
    connectedAt: row.connected_at,
    lastActiveAt: row.last_active_at,
  };
}

interface DbMcpOAuthClient {
  id: string;
  name: string | null;
  redirect_uris: string[];
  created_at: Date;
}

interface DbMcpOAuthGrant {
  id_client: string;
  id_user: string;
  expires_at: Date;
}

interface DbMcpOAuthCode extends DbMcpOAuthGrant {
  redirect_uri: string;
  code_challenge: string;
}

interface DbMcpOAuthRefreshGrant extends DbMcpOAuthGrant {
  id_family: string;
  family_created_at: Date;
}

interface DbMcpConnectedApp {
  id: string;
  name: string | null;
  redirect_uris: string[];
  connected_at: Date;
  last_active_at: Date;
}
