import {
  ArtifactIdDTO,
  ArtifactVisibilityDTO,
} from "~/modules/artifacts/contracts/http/artifact";
import { publishArtifact } from "~/modules/artifacts/contracts/tools/publish-artifact";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const replaceArtifact = defineTool({
  name: "replace_artifact",
  description: [
    "Replace the title and HTML of an existing artifact, keeping its link. Omit visibility to keep the current one.",
    "Read the current HTML with read_artifact first when only part of the page changes.",
    "Send the complete new HTML; it replaces the whole page and bumps the version.",
    "Returns { message, artifact }.",
  ].join("\n"),
  inputSchema: publishArtifact.inputSchema.extend({
    artifact_id: ArtifactIdDTO.describe(
      "Exact artifact ID returned by list_artifacts or publish_artifact",
    ),
    visibility: ArtifactVisibilityDTO.describe(
      "private or public. Omit it to keep the artifact's current visibility",
    ).optional(),
  }),
  mutating: true,
  external: {
    topic: ToolTopic.Artifacts,
    risk: ToolRisk.Write,
    isExternalOnly: true,
  },
});
