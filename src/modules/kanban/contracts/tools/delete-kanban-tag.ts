import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const deleteKanbanTag = defineTool({
  name: "delete_kanban_tag",
  description:
    "Permanently delete one tag and remove it from every card. The cards stay. Returns { message }.",
  inputSchema: z.object({
    tag_id: z
      .string()
      .uuid()
      .describe("Exact tag ID returned by get_kanban_board"),
  }),
  mutating: true,
  external: {
    topic: ToolTopic.Kanban,
    risk: ToolRisk.Destructive,
    isExternalOnly: true,
  },
});
