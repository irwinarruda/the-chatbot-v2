import { v4 as uuidv4 } from "uuid";
import { assertValid } from "~/shared/domain/domain-errors";
import { CredentialType } from "./credential-type";
import { Credential } from "./credentials";
import { isValidPhoneNumber, sanitizePhoneNumber } from "./phone-number";

const MAX_USER_NAME_LENGTH = 29;
const EMOJI_CUT_IN_HALF = /[\uD800-\uDBFF]$/;

type RestoredUserConfig = {
  id: string;
  name: string;
  phoneNumber?: string;
  email?: string;
  bsuid?: string;
  isInactive: boolean;
  createdAt: Date;
  updatedAt: Date;
  googleCredential?: Credential;
};

export class User {
  id: string;
  name: string;
  phoneNumber?: string;
  email?: string;
  bsuid?: string;
  isInactive: boolean;
  createdAt: Date;
  updatedAt: Date;
  googleCredential?: Credential;

  constructor(name = "", phoneNumber?: string, email?: string) {
    assertValid(
      name.length <= MAX_USER_NAME_LENGTH,
      `User name cannot have more than ${MAX_USER_NAME_LENGTH} characters`,
      "Chose another name and continue",
    );
    this.id = uuidv4();
    this.name = name;
    this.phoneNumber = parsePhoneNumber(phoneNumber);
    this.email = email;
    this.isInactive = false;
    this.createdAt = new Date();
    this.updatedAt = new Date();
  }

  static restore(config: RestoredUserConfig): User {
    return Object.assign(new User(), config);
  }

  updateEmail(email: string): void {
    this.email = email;
    this.updatedAt = new Date();
  }

  createGoogleCredential(
    accessToken: string,
    refreshToken: string,
    expiresInSeconds?: number,
  ): Credential {
    const googleCredential = new Credential(expiresInSeconds);
    googleCredential.idUser = this.id;
    googleCredential.accessToken = accessToken;
    googleCredential.refreshToken = refreshToken;
    this.googleCredential = googleCredential;
    return googleCredential;
  }

  addGoogleCredential(
    googleCredential: Credential,
  ): asserts this is User & { googleCredential: Credential } {
    assertValid(
      googleCredential.type === CredentialType.Google,
      "The credential must be from google",
    );
    this.googleCredential = googleCredential;
  }

  updateGoogleCredential(
    accessToken: string,
    refreshToken: string,
    expiresInSeconds?: number,
  ): void {
    assertValid(
      this.googleCredential,
      "The user does not have credentials to be updated",
    );
    this.googleCredential.update(accessToken, refreshToken, expiresInSeconds);
  }

  toJSON() {
    return {
      id: this.id,
      name: this.name,
      email: this.email,
      phoneNumber: this.phoneNumber,
      bsuid: this.bsuid,
    };
  }
}

export function shortenUserName(name: string): string {
  return name
    .trim()
    .slice(0, MAX_USER_NAME_LENGTH)
    .replace(EMOJI_CUT_IN_HALF, "")
    .trimEnd();
}

function parsePhoneNumber(phoneNumber?: string): string | undefined {
  if (!phoneNumber) return undefined;
  const sanitized = sanitizePhoneNumber(phoneNumber);
  assertValid(
    isValidPhoneNumber(sanitized),
    "User phone number is not valid",
    "Chose another phone number and continue",
  );
  return sanitized;
}
