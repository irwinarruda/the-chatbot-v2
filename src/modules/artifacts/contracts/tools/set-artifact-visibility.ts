import { z } from "zod";
import {
  ArtifactIdDTO,
  ArtifactVisibilityDTO,
} from "~/modules/artifacts/contracts/http/artifact";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const setArtifactVisibility = defineTool({
  name: "set_artifact_visibility",
  description:
    "Make one artifact private or public without changing its content. Returns { message, artifact }.",
  inputSchema: z.object({
    artifact_id: ArtifactIdDTO.describe(
      "Exact artifact ID returned by list_artifacts or publish_artifact",
    ),
    visibility: ArtifactVisibilityDTO.describe(
      "private (only the owner, signed in) or public (anyone with the link)",
    ),
  }),
  mutating: true,
  external: {
    topic: ToolTopic.Artifacts,
    risk: ToolRisk.Write,
    isExternalOnly: true,
  },
});
