import { Credential } from "~/modules/identity/domain/credentials";
import { User } from "~/modules/identity/domain/user";
import type { GoogleCredentialEncryptionService } from "~/modules/identity/server/utils/google-credential-encryption";
import type {
  DatabaseGateway,
  DatabaseGatewaySql,
} from "~/server/shared/database/database";

export class UserRepository {
  constructor(
    private readonly database: DatabaseGateway,
    private readonly encryption: GoogleCredentialEncryptionService,
  ) {}

  async findById(id: string): Promise<User | undefined> {
    const rows = await this.database.sql<DbUser[]>`
      ${selectUsers(this.database.sql)}
      WHERE id = ${id}
    `;
    return this.toFirstUser(rows);
  }

  async findByPhoneNumber(phoneNumber: string): Promise<User | undefined> {
    const rows = await this.database.sql<DbUser[]>`
      ${selectUsers(this.database.sql)}
      WHERE phone_number = ${phoneNumber}
    `;
    return this.toFirstUser(rows);
  }

  async findByEmail(
    email: string,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<User | undefined> {
    const rows = await sql<DbUser[]>`
      ${selectUsers(sql)}
      WHERE lower(email) = ${email.toLowerCase()}
    `;
    return this.toFirstUser(rows);
  }

  async findByChannelAddress(
    channelAddress: string,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<User | undefined> {
    const rows = await sql<DbUser[]>`
      ${selectUsers(sql)}
      WHERE bsuid = ${channelAddress}
        OR phone_number = ${channelAddress}
        OR lower(email) = ${channelAddress.toLowerCase()}
      LIMIT 1
    `;
    return this.toFirstUser(rows);
  }

  async create(
    user: User,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<void> {
    await sql`
      INSERT INTO users (id, name, phone_number, email, bsuid, created_at, updated_at)
      VALUES (${user.id}, ${user.name}, ${user.phoneNumber ?? null}, ${user.email ?? null}, ${user.bsuid ?? null}, ${user.createdAt}, ${user.updatedAt})
    `;
    if (user.googleCredential) {
      await this.createCredential(user.googleCredential, sql);
    }
  }

  async save(
    user: User,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<void> {
    await sql`
      UPDATE users
      SET
        name = ${user.name},
        email = ${user.email ?? null},
        phone_number = ${user.phoneNumber ?? null},
        bsuid = ${user.bsuid ?? null},
        is_inactive = ${user.isInactive},
        updated_at = ${user.updatedAt}
      WHERE id = ${user.id}
    `;
  }

  async createCredential(
    googleCredential: Credential,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<void> {
    await sql`
      INSERT INTO google_credentials (
        id,
        id_user,
        token_envelope,
        expires_in_seconds,
        expiration_date,
        created_at,
        updated_at
      )
      VALUES (
        ${googleCredential.id},
        ${googleCredential.idUser},
        ${sql.json(this.encryption.encrypt(googleCredential))},
        ${googleCredential.expiresInSeconds ?? null},
        ${googleCredential.expirationDate ?? null},
        ${googleCredential.createdAt},
        ${googleCredential.updatedAt}
      )
    `;
  }

  async saveCredential(
    googleCredential: Credential,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<void> {
    await sql`
      UPDATE google_credentials
      SET
        token_envelope = ${sql.json(this.encryption.encrypt(googleCredential))},
        expires_in_seconds = ${googleCredential.expiresInSeconds ?? null},
        expiration_date = ${googleCredential.expirationDate ?? null},
        updated_at = ${googleCredential.updatedAt}
      WHERE id = ${googleCredential.id}
    `;
  }

  async deleteById(id: string): Promise<void> {
    await this.database.sql`
      DELETE FROM users
      WHERE id = ${id}
    `;
  }

  private toFirstUser(rows: DbUser[]): User | undefined {
    const row = rows[0];
    if (!row) return undefined;
    return this.toUser(row);
  }

  private toUser(row: DbUser): User {
    return User.restore({
      id: row.id,
      name: row.name,
      phoneNumber: row.phone_number ?? undefined,
      email: row.email ?? undefined,
      bsuid: row.bsuid ?? undefined,
      isInactive: row.is_inactive,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      googleCredential: this.toCredential(row),
    });
  }

  private toCredential({
    id: idUser,
    google_credential: row,
  }: DbUser): Credential | undefined {
    if (!row) return undefined;
    return Credential.restore({
      ...this.encryption.decrypt(row.token_envelope, row.id, idUser),
      id: row.id,
      idUser,
      expiresInSeconds: row.expires_in_seconds ?? undefined,
      expirationDate: row.expiration_date
        ? new Date(row.expiration_date)
        : undefined,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    });
  }
}

function selectUsers(sql: DatabaseGatewaySql) {
  return sql`
    SELECT users.*, (
      SELECT to_jsonb(google_credentials)
      FROM google_credentials
      WHERE google_credentials.id_user = users.id
      LIMIT 1
    ) AS google_credential
    FROM users
  `;
}

interface DbUser {
  id: string;
  name: string;
  phone_number: string | null;
  email: string | null;
  bsuid: string | null;
  is_inactive: boolean;
  created_at: Date;
  updated_at: Date;
  google_credential: DbGoogleCredentialJson | null;
}

interface DbGoogleCredentialJson {
  id: string;
  token_envelope: unknown;
  expires_in_seconds: number | null;
  expiration_date: string | null;
  created_at: string;
  updated_at: string;
}
