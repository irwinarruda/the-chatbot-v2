import {
  AiProviderCredentialDTO,
  AiProviderCredentialEnvelopeDTO,
} from "~/modules/chat/domain/ai-provider-credential";
import { open, seal } from "~/modules/identity/server/utils/envelope";

const keyBytes = 32;

export class AiCredentialEncryption {
  private readonly key: Buffer;

  constructor(key: string) {
    this.key = Buffer.from(key, "base64");
    if (this.key.length !== keyBytes) {
      throw new Error(
        "The AI credential encryption key must decode to exactly 32 bytes",
      );
    }
  }

  encrypt(
    credential: AiProviderCredentialDTO,
    idUser: string,
    providerId: string,
  ): AiProviderCredentialEnvelopeDTO {
    return seal(
      this.key,
      JSON.stringify(AiProviderCredentialDTO.parse(credential)),
      associatedDataFor(idUser, providerId),
    );
  }

  decrypt(
    envelope: unknown,
    idUser: string,
    providerId: string,
  ): AiProviderCredentialDTO {
    try {
      const plaintext = open(
        this.key,
        AiProviderCredentialEnvelopeDTO.parse(envelope),
        associatedDataFor(idUser, providerId),
      );
      return AiProviderCredentialDTO.parse(JSON.parse(plaintext));
    } catch {
      throw new Error("Stored AI provider credential could not be decrypted");
    }
  }
}

function associatedDataFor(idUser: string, providerId: string): string {
  return `${idUser}\0${providerId}`;
}
