import { z } from "zod";
import { defineEndpoint } from "~/shared/contracts/http/endpoint";
import {
  ArtifactIdDTO,
  ArtifactSummaryResponseDTO,
  ArtifactsResponseDTO,
  ArtifactUploadTokenResponseDTO,
  ArtifactUploadTokenStatusResponseDTO,
  ArtifactViewerResponseDTO,
  ChangeArtifactVisibilityRequestDTO,
} from "./artifact";

const params = z.object({ artifactId: ArtifactIdDTO });

export const artifactEndpoints = {
  list: defineEndpoint({
    method: "GET",
    path: "/api/v1/web/artifacts",
    result: ArtifactsResponseDTO,
  }),
  view: defineEndpoint({
    method: "GET",
    path: "/api/v1/artifacts/$artifactId",
    params,
    result: ArtifactViewerResponseDTO,
  }),
  changeVisibility: defineEndpoint({
    method: "PATCH",
    path: "/api/v1/web/artifacts/$artifactId",
    params,
    body: ChangeArtifactVisibilityRequestDTO,
    result: ArtifactSummaryResponseDTO,
  }),
  delete: defineEndpoint({
    method: "DELETE",
    path: "/api/v1/web/artifacts/$artifactId",
    params,
  }),
  getUploadTokenStatus: defineEndpoint({
    method: "GET",
    path: "/api/v1/web/artifacts/token",
    result: ArtifactUploadTokenStatusResponseDTO,
  }),
  rotateUploadToken: defineEndpoint({
    method: "POST",
    path: "/api/v1/web/artifacts/token",
    result: ArtifactUploadTokenResponseDTO,
  }),
  revokeUploadToken: defineEndpoint({
    method: "DELETE",
    path: "/api/v1/web/artifacts/token",
  }),
};
