import type { ArtifactVisibility } from "./artifact-visibility";

export interface ReplaceArtifactDTO {
  title: string;
  html: string;
  visibility?: ArtifactVisibility;
}

export interface ArtifactUploadTokenStatusDTO {
  configured: boolean;
  createdAt?: Date;
  lastUsedAt?: Date;
}

export interface CreatedArtifactUploadTokenDTO {
  configured: boolean;
  token: string;
  createdAt: Date;
}
