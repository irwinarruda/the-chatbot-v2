import { z } from "zod";
import { ArtifactIdDTO } from "~/modules/artifacts/contracts/http/artifact";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const deleteArtifact = defineTool({
  name: "delete_artifact",
  description:
    "Permanently delete one artifact; its link stops working. Returns { message }.",
  inputSchema: z.object({
    artifact_id: ArtifactIdDTO.describe(
      "Exact artifact ID returned by list_artifacts or publish_artifact",
    ),
  }),
  mutating: true,
  external: {
    topic: ToolTopic.Artifacts,
    risk: ToolRisk.Destructive,
    isExternalOnly: true,
  },
});
