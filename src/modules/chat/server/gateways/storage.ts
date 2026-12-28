import type { UploadFileDTO } from "~/modules/chat/domain/storage";

export interface StorageGateway {
  uploadFile(dto: UploadFileDTO): Promise<string>;
}
