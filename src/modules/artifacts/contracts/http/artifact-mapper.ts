import type {
  Artifact,
  ArtifactSummaryDTO,
} from "~/modules/artifacts/domain/artifact";
import {
  type ArtifactSummaryResponseDTO,
  ArtifactViewerResponseDTO,
  PublishArtifactResponseDTO,
} from "./artifact";

export function toArtifactSummaryResponse(
  artifact: ArtifactSummaryDTO,
): ArtifactSummaryResponseDTO {
  return {
    id: artifact.id,
    title: artifact.title,
    visibility: artifact.visibility,
    version: artifact.version,
    createdAt: artifact.createdAt.toISOString(),
    updatedAt: artifact.updatedAt.toISOString(),
  };
}

export function toArtifactViewerResponse(
  artifact: Artifact,
): ArtifactViewerResponseDTO {
  return ArtifactViewerResponseDTO.parse({
    artifact: {
      ...toArtifactSummaryResponse(artifact),
      renderedHtml: artifact.renderedHtml,
    },
  });
}

export function toPublishArtifactResponse(
  artifact: Artifact,
  baseUrl: string,
): PublishArtifactResponseDTO {
  return PublishArtifactResponseDTO.parse({
    artifact: toArtifactSummaryResponse(artifact),
    url: toArtifactUrl(artifact.id, baseUrl),
  });
}

export function toArtifactUrl(artifactId: string, baseUrl: string): string {
  return new URL(`/a/${artifactId}`, baseUrl).href;
}
