import { createFileRoute } from "@tanstack/react-router";
import { artifactEndpoints } from "~/modules/artifacts/contracts/http/artifact-endpoints";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";

export const Route = createFileRoute("/api/v1/web/artifacts/token")({
  server: {
    handlers: {
      GET: handle(
        artifactEndpoints.getUploadTokenStatus,
        async ({ context }) => {
          const { configured, createdAt, lastUsedAt } =
            await getServer().services.artifacts.getUploadTokenStatus(
              context.webAuth.userId,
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
          context.webAuth.userId,
        );
        return { ...created, createdAt: created.createdAt.toISOString() };
      }),
      DELETE: handle(
        artifactEndpoints.revokeUploadToken,
        async ({ context }) => {
          await getServer().services.artifacts.revokeUploadToken(
            context.webAuth.userId,
          );
        },
      ),
    },
  },
});
