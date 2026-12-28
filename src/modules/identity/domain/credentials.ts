import { v4 as uuidv4 } from "uuid";
import { CredentialType } from "./credential-type";

interface RestoredCredentialConfig {
  id: string;
  idUser: string;
  accessToken: string;
  refreshToken: string;
  expiresInSeconds?: number;
  expirationDate?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export class Credential {
  id: string;
  idUser: string;
  accessToken: string;
  refreshToken: string;
  expiresInSeconds?: number;
  expirationDate?: Date;
  type: CredentialType;
  createdAt: Date;
  updatedAt: Date;

  constructor(expiresInSeconds?: number) {
    this.id = uuidv4();
    this.idUser = "";
    this.accessToken = "";
    this.refreshToken = "";
    this.type = CredentialType.Google;
    this.expiresInSeconds = expiresInSeconds;
    this.expirationDate = expirationDateAfter(expiresInSeconds);
    this.createdAt = new Date();
    this.updatedAt = new Date();
  }

  static restore(config: RestoredCredentialConfig): Credential {
    return Object.assign(new Credential(), config);
  }

  update(
    accessToken: string,
    refreshToken: string,
    expiresInSeconds?: number,
  ): void {
    this.accessToken = accessToken;
    this.refreshToken = refreshToken;
    this.expiresInSeconds = expiresInSeconds;
    this.expirationDate = expirationDateAfter(expiresInSeconds);
    this.updatedAt = new Date();
  }

  toJSON() {
    return {
      id: this.id,
      idUser: this.idUser,
      type: this.type.toLowerCase(),
      createdAt: this.createdAt.toISOString(),
      updatedAt: this.updatedAt.toISOString(),
    };
  }
}

function expirationDateAfter(expiresInSeconds?: number): Date | undefined {
  if (expiresInSeconds === undefined) return undefined;
  return new Date(Date.now() + expiresInSeconds * 1000);
}
