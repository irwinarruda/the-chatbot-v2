import type { CredentialStore } from "@earendil-works/pi-ai";
import { AiProviderCredentialDTO } from "~/modules/chat/domain/ai-provider-credential";
import type { AiCredentialStore } from "./ai-credential-store";

export function createPiCredentialStore(
  store: AiCredentialStore,
  idUser: string,
): CredentialStore {
  return {
    read: (providerId) => store.read(idUser, providerId),
    list: () => store.list(idUser),
    modify: (providerId, update) =>
      store.modify(idUser, providerId, async (current) => {
        const credential = await update(current);
        if (credential === undefined) return undefined;
        return AiProviderCredentialDTO.parse(credential);
      }),
    delete: (providerId) => store.delete(idUser, providerId),
  };
}
