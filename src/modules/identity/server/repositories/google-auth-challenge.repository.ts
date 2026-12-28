import { randomUUID } from "node:crypto";
import {
  createSecret,
  hashSecret,
} from "~/modules/identity/server/utils/secrets";
import type {
  DatabaseGateway,
  DatabaseGatewaySql,
} from "~/server/shared/database/database";

export interface GoogleAuthChallenge {
  id: string;
  channelAddress: string;
}

export class GoogleAuthChallengeRepository {
  constructor(private readonly database: DatabaseGateway) {}

  async issue(
    channelAddress: string,
    ttlMs: number,
    createdAt: Date,
  ): Promise<string> {
    const challenge = createSecret("", 16);
    const expiresAt = new Date(createdAt.getTime() + ttlMs);
    await this.database.sql`
      DELETE FROM google_auth_challenges
      WHERE expires_at <= NOW()
    `;
    await this.database.sql`
      INSERT INTO google_auth_challenges (
        id,
        token_hash,
        channel_address,
        expires_at,
        created_at
      )
      VALUES (
        ${randomUUID()},
        ${hashSecret(challenge)},
        ${channelAddress},
        ${expiresAt},
        ${createdAt}
      )
    `;
    return challenge;
  }

  async findActive(
    challenge: string,
    sql: DatabaseGatewaySql = this.database.sql,
    isLocked = false,
  ): Promise<GoogleAuthChallenge | undefined> {
    const rows = await sql<DbGoogleAuthChallenge[]>`
      SELECT *
      FROM google_auth_challenges
      WHERE token_hash = ${hashSecret(challenge)}
        AND consumed_at IS NULL
        AND expires_at > NOW()
      ${isLocked ? sql`FOR UPDATE` : sql``}
    `;
    const row = rows[0];
    if (!row) return undefined;
    return { id: row.id, channelAddress: row.channel_address };
  }

  async consume(
    id: string,
    consumedAt: Date,
    sql: DatabaseGatewaySql,
  ): Promise<void> {
    await sql`
      UPDATE google_auth_challenges
      SET consumed_at = ${consumedAt}
      WHERE id = ${id}
    `;
  }

  async consumeActive(challenge: string, consumedAt: Date): Promise<boolean> {
    const consumed = await this.database.sql<{ id: string }[]>`
      UPDATE google_auth_challenges
      SET consumed_at = ${consumedAt}
      WHERE token_hash = ${hashSecret(challenge)}
        AND consumed_at IS NULL
        AND expires_at > NOW()
      RETURNING id
    `;
    return consumed.length > 0;
  }
}

interface DbGoogleAuthChallenge {
  id: string;
  token_hash: Buffer;
  channel_address: string;
  expires_at: Date;
  consumed_at: Date | null;
  created_at: Date;
}
