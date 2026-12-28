import {
  toArtifactSummaryResponse,
  toArtifactUrl,
} from "~/modules/artifacts/contracts/http/artifact-mapper";
import { deleteArtifact } from "~/modules/artifacts/contracts/tools/delete-artifact";
import { listArtifacts } from "~/modules/artifacts/contracts/tools/list-artifacts";
import { publishArtifact } from "~/modules/artifacts/contracts/tools/publish-artifact";
import { readArtifact } from "~/modules/artifacts/contracts/tools/read-artifact";
import { replaceArtifact } from "~/modules/artifacts/contracts/tools/replace-artifact";
import { setArtifactVisibility } from "~/modules/artifacts/contracts/tools/set-artifact-visibility";
import type { ArtifactSummaryDTO } from "~/modules/artifacts/domain/artifact";
import type { ArtifactService } from "~/modules/artifacts/server/services/artifact.service";
import type { AiToolContext } from "~/modules/chat/server/services/tool-executor.service";
import type { ToolRouter } from "~/modules/chat/server/services/tool-router.service";

export function registerArtifactTools(
  tools: ToolRouter,
  artifactService: ArtifactService,
) {
  tools.handleForUser(listArtifacts, async (_input, user, context) => {
    const artifacts = await artifactService.listArtifacts(user.id);
    return {
      count: artifacts.length,
      artifacts: artifacts.map((artifact) =>
        toArtifactToolResult(artifact, context),
      ),
    };
  });
  tools.handleForUser(readArtifact, async (input, user, context) => {
    const artifact = await artifactService.getOwnedArtifact(
      user.id,
      input.artifact_id,
    );
    return {
      artifact: toArtifactToolResult(artifact, context),
      html: artifact.sourceHtml,
    };
  });
  tools.handleForUser(publishArtifact, async (input, user, context) => {
    const artifact = await artifactService.publishArtifact(user.id, input);
    return {
      message: "Artifact published",
      artifact: toArtifactToolResult(artifact, context),
    };
  });
  tools.handleForUser(
    replaceArtifact,
    async ({ artifact_id, ...input }, user, context) => {
      const artifact = await artifactService.replaceArtifact(
        user.id,
        artifact_id,
        input,
      );
      return {
        message: "Artifact replaced",
        artifact: toArtifactToolResult(artifact, context),
      };
    },
  );
  tools.handleForUser(setArtifactVisibility, async (input, user, context) => {
    const artifact = await artifactService.changeVisibility(
      user.id,
      input.artifact_id,
      input.visibility,
    );
    return {
      message: "Artifact visibility changed",
      artifact: toArtifactToolResult(artifact, context),
    };
  });
  tools.handleForUser(deleteArtifact, async (input, user) => {
    await artifactService.deleteArtifact(user.id, input.artifact_id);
    return { message: "Artifact deleted" };
  });
}

function toArtifactToolResult(
  artifact: ArtifactSummaryDTO,
  context: AiToolContext,
) {
  const url = context.publicOrigin
    ? toArtifactUrl(artifact.id, context.publicOrigin)
    : undefined;
  return { ...toArtifactSummaryResponse(artifact), url };
}
