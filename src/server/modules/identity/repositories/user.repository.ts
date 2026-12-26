import { Credential } from "~/domain/identity/credentials";
import { User } from "~/domain/identity/user";
import type { GoogleCredentialEncryptionService } from "~/server/modules/identity/utils/google-credential-encryption";
import type {
  DatabaseGateway,
  DatabaseGatewaySql,
} from "~/server/shared/database/database";

export class UserRepository {
  constructor(
    private readonly database: DatabaseGateway,
    private readonly encryption: GoogleCredentialEncryptionService,
  ) {}

  async list(): Promise<User[]> {
    const rows = await this.database.sql<DbUser[]>`
      ${selectUsers(this.database.sql)}
    `;
    return rows.map((row) => this.hydrate(row));
  }

  async findById(id: string): Promise<User | undefined> {
    const rows = await this.database.sql<DbUser[]>`
      ${selectUsers(this.database.sql)}
      WHERE id = ${id}
    `;
    return this.hydrateFirst(rows);
  }

  async findByPhoneNumber(phoneNumber: string): Promise<User | undefined> {
    const rows = await this.database.sql<DbUser[]>`
      ${selectUsers(this.database.sql)}
      WHERE phone_number = ${phoneNumber}
    `;
    return this.hydrateFirst(rows);
  }

  async findByBsuid(bsuid: string): Promise<User | undefined> {
    const rows = await this.database.sql<DbUser[]>`
      ${selectUsers(this.database.sql)}
      WHERE bsuid = ${bsuid}
    `;
    return this.hydrateFirst(rows);
  }

  async findByEmail(
    email: string,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<User | undefined> {
    const rows = await sql<DbUser[]>`
      ${selectUsers(sql)}
      WHERE lower(email) = ${email.toLowerCase()}
    `;
    return this.hydrateFirst(rows);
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
    return this.hydrateFirst(rows);
  }

  async create(
    user: User,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<void> {
    const email = user.email ?? null;
    const phoneNumber = user.phoneNumber ?? null;
    const bsuid = user.bsuid ?? null;
    await sql`
      INSERT INTO users (id, name, phone_number, email, bsuid, created_at, updated_at)
      VALUES (${user.id}, ${user.name}, ${phoneNumber}, ${email}, ${bsuid}, ${user.createdAt}, ${user.updatedAt})
    `;
    if (user.googleCredential) {
      await this.createCredential(user.googleCredential, sql);
    }
  }

  async save(
    user: User,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<void> {
    const email = user.email ?? null;
    const phoneNumber = user.phoneNumber ?? null;
    const bsuid = user.bsuid ?? null;
    await sql`
      UPDATE users
      SET
        name = ${user.name},
        email = ${email},
        phone_number = ${phoneNumber},
        bsuid = ${bsuid},
        is_inactive = ${user.isInactive},
        updated_at = ${user.updatedAt}
      WHERE id = ${user.id}
    `;
  }

  async createCredential(
    googleCredential: Credential,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<void> {
    const expiresInSeconds = googleCredential.expiresInSeconds ?? null;
    const expirationDate = googleCredential.expirationDate ?? null;
    const tokenEnvelope = this.encryption.encrypt(googleCredential);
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
        ${sql.json(tokenEnvelope)},
        ${expiresInSeconds},
        ${expirationDate},
        ${googleCredential.createdAt},
        ${googleCredential.updatedAt}
      )
    `;
  }

  async saveCredential(
    googleCredential: Credential,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<void> {
    const expiresInSeconds = googleCredential.expiresInSeconds ?? null;
    const expirationDate = googleCredential.expirationDate ?? null;
    const tokenEnvelope = this.encryption.encrypt(googleCredential);
    await sql`
      UPDATE google_credentials
      SET
        token_envelope = ${sql.json(tokenEnvelope)},
        expires_in_seconds = ${expiresInSeconds},
        expiration_date = ${expirationDate},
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

  async deleteByChannelAddress(channelAddress: string): Promise<void> {
    await this.database.sql`
      DELETE FROM users
      WHERE id = (
        SELECT id FROM users
        WHERE bsuid = ${channelAddress}
          OR phone_number = ${channelAddress}
          OR lower(email) = ${channelAddress.toLowerCase()}
        LIMIT 1
      );
    `;
  }

  private hydrateFirst(rows: DbUser[]): User | undefined {
    const row = rows[0];
    if (!row) return undefined;
    return this.hydrate(row);
  }

  private hydrate(dbUser: DbUser): User {
    const dbCred = dbUser.google_credential;
    let googleCredential: Credential | undefined;
    if (dbCred) {
      const { accessToken, refreshToken } = this.encryption.decrypt(
        dbCred.token_envelope,
        dbCred.id,
        dbUser.id,
      );
      googleCredential = Credential.restore({
        id: dbCred.id,
        idUser: dbUser.id,
        accessToken,
        refreshToken,
        expiresInSeconds: dbCred.expires_in_seconds ?? undefined,
        expirationDate: dbCred.expiration_date
          ? new Date(dbCred.expiration_date)
          : undefined,
        createdAt: new Date(dbCred.created_at),
        updatedAt: new Date(dbCred.updated_at),
      });
    }
    return User.restore({
      id: dbUser.id,
      name: dbUser.name,
      phoneNumber: dbUser.phone_number ?? undefined,
      email: dbUser.email ?? undefined,
      bsuid: dbUser.bsuid ?? undefined,
      isInactive: dbUser.is_inactive,
      createdAt: dbUser.created_at,
      updatedAt: dbUser.updated_at,
      googleCredential,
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
