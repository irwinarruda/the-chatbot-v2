import type { ArtifactUploadTokenStatusDTO } from "~/modules/artifacts/domain/artifact-commands";
import { hashSecret } from "~/modules/identity/server/utils/secrets";
import type { DatabaseGateway } from "~/server/shared/database/database";

export class ArtifactUploadTokenRepository {
  constructor(private readonly database: DatabaseGateway) {}

  async create(idUser: string, token: string, createdAt: Date): Promise<void> {
    await this.database.sql`
      INSERT INTO artifact_upload_tokens (
        id_user,
        token_hash,
        created_at,
        last_used_at
      )
      VALUES (
        ${idUser},
        ${hashSecret(token)},
        ${createdAt},
        ${null}
      )
      ON CONFLICT (id_user) DO UPDATE SET
        token_hash = EXCLUDED.token_hash,
        created_at = EXCLUDED.created_at,
        last_used_at = NULL
    `;
  }

  async getStatus(idUser: string): Promise<ArtifactUploadTokenStatusDTO> {
    const rows = await this.database.sql<DbArtifactUploadToken[]>`
      SELECT created_at, last_used_at
      FROM artifact_upload_tokens
      WHERE id_user = ${idUser}
    `;
    const row = rows[0];
    if (!row) return { configured: false };
    return {
      configured: true,
      createdAt: row.created_at,
      lastUsedAt: row.last_used_at ?? undefined,
    };
  }

  async delete(idUser: string): Promise<void> {
    await this.database.sql`
      DELETE FROM artifact_upload_tokens WHERE id_user = ${idUser}
    `;
  }

  async use(token: string, usedAt: Date): Promise<string | undefined> {
    const rows = await this.database.sql<Array<{ id_user: string }>>`
      UPDATE artifact_upload_tokens
      SET last_used_at = ${usedAt}
      WHERE token_hash = ${hashSecret(token)}
      RETURNING id_user
    `;
    return rows[0]?.id_user;
  }
}

interface DbArtifactUploadToken {
  created_at: Date;
  last_used_at: Date | null;
}
