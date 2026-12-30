import type { ArtifactVisibility } from "./artifact-visibility";

export type ReplaceArtifactDTO = {
  title: string;
  html: string;
  visibility?: ArtifactVisibility;
};

export type ArtifactUploadTokenStatusDTO = {
  configured: boolean;
  createdAt?: Date;
  lastUsedAt?: Date;
};

export type CreatedArtifactUploadTokenDTO = {
  configured: boolean;
  token: string;
  createdAt: Date;
};
