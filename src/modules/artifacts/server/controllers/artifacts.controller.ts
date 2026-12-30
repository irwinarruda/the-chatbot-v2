import { createFileRoute } from "@tanstack/react-router";
import { PublishArtifactRequestDTO } from "~/modules/artifacts/contracts/http/artifact";
import { toPublishArtifactResponse } from "~/modules/artifacts/contracts/http/artifact-mapper";
import { ARTIFACT_MAX_REQUEST_BYTES } from "~/modules/artifacts/domain/artifact-limits";
import { getServer } from "~/server/production";
import { requireBearerToken } from "~/server/shared/http/utils/bearer-token";
import { jsonResponse } from "~/server/shared/http/utils/http";
import { parseJsonRequest } from "~/server/shared/http/utils/json-request";

export const Route = createFileRoute("/api/v1/artifacts")({
  server: {
    handlers: {
      async POST({ request }) {
        const artifactService = getServer().services.artifacts;
        const idUser = await artifactService.authenticateUploadToken(
          requireBearerToken(request),
        );
        const body = PublishArtifactRequestDTO.parse(
          await parseJsonRequest(request, {
            maxBytes: ARTIFACT_MAX_REQUEST_BYTES,
          }),
        );
        const artifact = await artifactService.publishArtifact(idUser, body);
        return jsonResponse(toPublishArtifactResponse(artifact, request.url), {
          status: 201,
        });
      },
    },
  },
});
