import { createFileRoute } from "@tanstack/react-router";
import { artifactEndpoints } from "~/modules/artifacts/contracts/http/artifact-endpoints";
import { toArtifactSummaryResponse } from "~/modules/artifacts/contracts/http/artifact-mapper";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";
import { requireWebUser } from "~/server/shared/http/utils/web-user";

export const Route = createFileRoute("/api/v1/web/artifacts")({
  server: {
    handlers: {
      GET: handle(artifactEndpoints.list, async ({ context }) => {
        const artifacts = await getServer().services.artifacts.listArtifacts(
          requireWebUser(context).id,
        );
        return { artifacts: artifacts.map(toArtifactSummaryResponse) };
      }),
    },
  },
});
