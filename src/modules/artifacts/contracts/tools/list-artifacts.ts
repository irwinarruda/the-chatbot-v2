import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const listArtifacts = defineTool({
  name: "list_artifacts",
  description:
    "List the user's published HTML artifacts, newest first. Returns { count, artifacts: [ { id, title, visibility, version, createdAt, updatedAt, url } ] }.",
  inputSchema: z.object({}),
  mutating: false,
  external: {
    topic: ToolTopic.Artifacts,
    risk: ToolRisk.Read,
    isExternalOnly: true,
  },
});
