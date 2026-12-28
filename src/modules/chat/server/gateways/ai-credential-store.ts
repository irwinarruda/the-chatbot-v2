import type {
  AiProviderCredentialDTO,
  AiProviderCredentialInfoDTO,
} from "~/modules/chat/domain/ai-provider-credential";

export interface AiCredentialStore {
  read(
    idUser: string,
    providerId: string,
  ): Promise<AiProviderCredentialDTO | undefined>;
  list(idUser: string): Promise<readonly AiProviderCredentialInfoDTO[]>;
  modify(
    idUser: string,
    providerId: string,
    update: (
      current: AiProviderCredentialDTO | undefined,
    ) => Promise<AiProviderCredentialDTO | undefined>,
  ): Promise<AiProviderCredentialDTO | undefined>;
  delete(idUser: string, providerId: string): Promise<void>;
}
