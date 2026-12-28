import { z } from "zod";
import {
  AiProviderCredentialDTO,
  AiProviderCredentialInfoDTO,
} from "~/modules/chat/domain/ai-provider-credential";
import type { AiCredentialStore } from "~/modules/chat/server/gateways/ai-credential-store";
import type { AiCredentialEncryption } from "~/modules/chat/server/utils/ai-credential-encryption";
import type {
  DatabaseGateway,
  DatabaseGatewaySql,
} from "~/server/shared/database/database";

const providerIdSchema = z.string().trim().min(1).max(100);

export class AiCredentialRepository implements AiCredentialStore {
  constructor(
    private readonly database: DatabaseGateway,
    private readonly encryption: AiCredentialEncryption,
  ) {}

  async read(
    idUser: string,
    providerId: string,
  ): Promise<AiProviderCredentialDTO | undefined> {
    return this.readCredential(idUser, providerIdSchema.parse(providerId));
  }

  async list(idUser: string): Promise<readonly AiProviderCredentialInfoDTO[]> {
    const rows = await this.database.sql<DbAiProviderCredentialInfo[]>`
      SELECT provider_id, credential_type
      FROM ai_provider_credentials
      WHERE id_user = ${idUser}
      ORDER BY provider_id
    `;
    return rows.map((row) =>
      AiProviderCredentialInfoDTO.parse({
        providerId: row.provider_id,
        type: row.credential_type,
      }),
    );
  }

  async modify(
    idUser: string,
    providerId: string,
    update: (
      current: AiProviderCredentialDTO | undefined,
    ) => Promise<AiProviderCredentialDTO | undefined>,
  ): Promise<AiProviderCredentialDTO | undefined> {
    const parsedProviderId = providerIdSchema.parse(providerId);
    return this.database.transaction(async (sql) => {
      await this.lockCredential(sql, idUser, parsedProviderId);
      const current = await this.readCredential(idUser, parsedProviderId, sql);
      const candidate = await update(current);
      if (candidate === undefined) return current;
      const credential = AiProviderCredentialDTO.parse(candidate);
      const envelope = this.encryption.encrypt(
        credential,
        idUser,
        parsedProviderId,
      );
      await sql`
        INSERT INTO ai_provider_credentials (
          id_user,
          provider_id,
          credential_type,
          credential_envelope
        )
        VALUES (
          ${idUser},
          ${parsedProviderId},
          ${credential.type},
          ${sql.json(envelope)}
        )
        ON CONFLICT (id_user, provider_id)
        DO UPDATE SET
          credential_type = EXCLUDED.credential_type,
          credential_envelope = EXCLUDED.credential_envelope,
          updated_at = timezone('utc', now())
      `;
      return credential;
    });
  }

  async delete(idUser: string, providerId: string): Promise<void> {
    const parsedProviderId = providerIdSchema.parse(providerId);
    await this.database.transaction(async (sql) => {
      await this.lockCredential(sql, idUser, parsedProviderId);
      await sql`
        DELETE FROM ai_provider_credentials
        WHERE id_user = ${idUser}
          AND provider_id = ${parsedProviderId}
      `;
    });
  }

  private async readCredential(
    idUser: string,
    providerId: string,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<AiProviderCredentialDTO | undefined> {
    const rows = await sql<DbAiProviderCredential[]>`
      SELECT credential_envelope
      FROM ai_provider_credentials
      WHERE id_user = ${idUser}
        AND provider_id = ${providerId}
    `;
    const row = rows[0];
    if (!row) return undefined;
    return this.encryption.decrypt(row.credential_envelope, idUser, providerId);
  }

  private async lockCredential(
    sql: DatabaseGatewaySql,
    idUser: string,
    providerId: string,
  ): Promise<void> {
    const lockKey = `ai-provider-credential:${idUser}:${providerId}`;
    await sql`
      SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0::bigint))
    `;
  }
}

interface DbAiProviderCredential {
  credential_envelope: unknown;
}

interface DbAiProviderCredentialInfo {
  provider_id: string;
  credential_type: string;
}
