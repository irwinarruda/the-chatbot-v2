import { z } from "zod";
import { PublishArtifactRequestDTO } from "~/modules/artifacts/contracts/http/artifact";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const publishArtifact = defineTool({
  name: "publish_artifact",
  description: [
    "Publish a new self-contained HTML page as an artifact and get its link.",
    "Scripts are removed and the page is sandboxed, so use HTML and CSS only.",
    "Private artifacts open only for the signed-in owner; public ones open for anyone with the link.",
    "Returns { message, artifact: { id, title, visibility, version, createdAt, updatedAt, url } }.",
  ].join("\n"),
  inputSchema: z.object({
    title: PublishArtifactRequestDTO.shape.title.describe(
      "Short page title, at most 160 characters",
    ),
    html: PublishArtifactRequestDTO.shape.html.describe(
      "Complete self-contained HTML document, at most 1 MiB",
    ),
    visibility: PublishArtifactRequestDTO.shape.visibility.describe(
      "private (only the owner, signed in) or public (anyone with the link). Defaults to private",
    ),
  }),
  mutating: true,
  external: {
    topic: ToolTopic.Artifacts,
    risk: ToolRisk.Write,
    isExternalOnly: true,
  },
});
