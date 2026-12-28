import { z } from "zod";
import { ArtifactIdDTO } from "~/modules/artifacts/contracts/http/artifact";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const readArtifact = defineTool({
  name: "read_artifact",
  description: [
    "Read one artifact with the HTML it was published with.",
    "Use this before replace_artifact, which needs the complete new page.",
    "Returns { artifact, html }.",
  ].join("\n"),
  inputSchema: z.object({
    artifact_id: ArtifactIdDTO.describe(
      "Exact artifact ID returned by list_artifacts or publish_artifact",
    ),
  }),
  mutating: false,
  external: {
    topic: ToolTopic.Artifacts,
    risk: ToolRisk.Read,
    isExternalOnly: true,
  },
});
