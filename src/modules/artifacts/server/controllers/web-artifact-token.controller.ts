import { createFileRoute } from "@tanstack/react-router";
import { artifactEndpoints } from "~/modules/artifacts/contracts/http/artifact-endpoints";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";
import { requireWebUser } from "~/server/shared/http/utils/web-user";

export const Route = createFileRoute("/api/v1/web/artifacts/token")({
  server: {
    handlers: {
      GET: handle(
        artifactEndpoints.getUploadTokenStatus,
        async ({ context }) => {
          const { configured, createdAt, lastUsedAt } =
            await getServer().services.artifacts.getUploadTokenStatus(
              requireWebUser(context).id,
            );
          return {
            configured,
            createdAt: createdAt?.toISOString(),
            lastUsedAt: lastUsedAt?.toISOString(),
          };
        },
      ),
      POST: handle(artifactEndpoints.rotateUploadToken, async ({ context }) => {
        const created = await getServer().services.artifacts.rotateUploadToken(
          requireWebUser(context).id,
        );
        return { ...created, createdAt: created.createdAt.toISOString() };
      }),
      DELETE: handle(
        artifactEndpoints.revokeUploadToken,
        async ({ context }) => {
          await getServer().services.artifacts.revokeUploadToken(
            requireWebUser(context).id,
          );
        },
      ),
    },
  },
});
