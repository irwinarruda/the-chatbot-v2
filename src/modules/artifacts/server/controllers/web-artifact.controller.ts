import { createFileRoute } from "@tanstack/react-router";
import { artifactEndpoints } from "~/modules/artifacts/contracts/http/artifact-endpoints";
import { toArtifactSummaryResponse } from "~/modules/artifacts/contracts/http/artifact-mapper";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";
import { requireWebUser } from "~/server/shared/http/utils/web-user";

export const Route = createFileRoute("/api/v1/web/artifacts/$artifactId")({
  server: {
    handlers: {
      PATCH: handle(
        artifactEndpoints.changeVisibility,
        async ({ params, body, context }) => {
          const artifact =
            await getServer().services.artifacts.changeVisibility(
              requireWebUser(context).id,
              params.artifactId,
              body.visibility,
            );
          return toArtifactSummaryResponse(artifact);
        },
      ),
      DELETE: handle(artifactEndpoints.delete, async ({ params, context }) => {
        await getServer().services.artifacts.deleteArtifact(
          requireWebUser(context).id,
          params.artifactId,
        );
      }),
    },
  },
});
