import type { UploadFileDTO } from "~/modules/chat/domain/storage";

export type StorageGateway = {
  uploadFile(dto: UploadFileDTO): Promise<string>;
};
