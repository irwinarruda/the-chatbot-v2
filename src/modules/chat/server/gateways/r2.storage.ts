import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { UploadFileDTO } from "~/modules/chat/domain/storage";
import type { R2Config } from "~/server/shared/config/config";
import type { StorageGateway } from "./storage";

export class R2StorageGateway implements StorageGateway {
  private readonly client: S3Client;

  constructor(private readonly config: R2Config) {
    this.client = new S3Client({
      region: "auto",
      endpoint: config.serviceUrl,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
      forcePathStyle: true,
    });
  }

  async uploadFile(dto: UploadFileDTO): Promise<string> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.config.bucketName,
        Key: dto.key,
        Body: dto.content,
        ContentType: dto.contentType,
      }),
    );
    return `${this.config.publicUrl}/${dto.key}`;
  }
}
