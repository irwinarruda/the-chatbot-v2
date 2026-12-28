import type {
  ArtifactDTO,
  ArtifactUploadTokenResponseDTO,
  ArtifactUploadTokenStatusResponseDTO,
  ArtifactViewerDTO,
} from "~/modules/artifacts/contracts/http/artifact";
import type { ArtifactVisibility } from "~/modules/artifacts/domain/artifact-visibility";

export interface IArtifactRepository {
  listArtifacts(): Promise<ArtifactDTO[]>;
  getArtifact(id: string): Promise<ArtifactViewerDTO>;
  changeVisibility(
    id: string,
    visibility: ArtifactVisibility,
  ): Promise<ArtifactDTO>;
  deleteArtifact(id: string): Promise<void>;
  getUploadTokenStatus(): Promise<ArtifactUploadTokenStatusResponseDTO>;
  rotateUploadToken(): Promise<ArtifactUploadTokenResponseDTO>;
  revokeUploadToken(): Promise<void>;
}
