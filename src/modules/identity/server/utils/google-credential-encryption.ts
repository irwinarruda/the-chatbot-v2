import type { Credential } from "~/modules/identity/domain/credentials";
import {
  GoogleCredentialEnvelopeDTO,
  GoogleCredentialSecretDTO,
} from "~/modules/identity/domain/google-credential-secrets";
import { open, seal } from "./envelope";

export class GoogleCredentialEncryptionService {
  private readonly key: Buffer;

  constructor(key: string) {
    this.key = Buffer.from(key, "base64");
  }

  encrypt(credential: Credential): GoogleCredentialEnvelopeDTO {
    const plaintext = JSON.stringify({
      accessToken: credential.accessToken,
      refreshToken: credential.refreshToken,
    } satisfies GoogleCredentialSecretDTO);
    return seal(
      this.key,
      plaintext,
      associatedDataFor(credential.id, credential.idUser),
    );
  }

  decrypt(
    envelope: unknown,
    credentialId: string,
    idUser: string,
  ): GoogleCredentialSecretDTO {
    try {
      const plaintext = open(
        this.key,
        GoogleCredentialEnvelopeDTO.parse(envelope),
        associatedDataFor(credentialId, idUser),
      );
      return GoogleCredentialSecretDTO.parse(JSON.parse(plaintext));
    } catch {
      throw new Error("Stored Google credential could not be decrypted");
    }
  }
}

function associatedDataFor(credentialId: string, idUser: string): string {
  return `${idUser}\0${credentialId}`;
}
