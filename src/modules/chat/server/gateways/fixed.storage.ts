import type { UploadFileDTO } from "~/modules/chat/domain/storage";
import type { StorageGateway } from "./storage";

export class FixedStorageGateway implements StorageGateway {
  async uploadFile(dto: UploadFileDTO): Promise<string> {
    return `https://test-storage.example.com/${dto.key}`;
  }
}
