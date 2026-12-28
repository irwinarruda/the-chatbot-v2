import { createFileRoute } from "@tanstack/react-router";
import { artifactEndpoints } from "~/modules/artifacts/contracts/http/artifact-endpoints";
import { toArtifactSummaryResponse } from "~/modules/artifacts/contracts/http/artifact-mapper";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";

export const Route = createFileRoute("/api/v1/web/artifacts/$artifactId")({
  server: {
    handlers: {
      PATCH: handle(
        artifactEndpoints.changeVisibility,
        async ({ params, body, context }) => {
          const artifact =
            await getServer().services.artifacts.changeVisibility(
              context.webAuth.userId,
              params.artifactId,
              body.visibility,
            );
          return toArtifactSummaryResponse(artifact);
        },
      ),
      DELETE: handle(artifactEndpoints.delete, async ({ params, context }) => {
        await getServer().services.artifacts.deleteArtifact(
          context.webAuth.userId,
          params.artifactId,
        );
      }),
    },
  },
});
