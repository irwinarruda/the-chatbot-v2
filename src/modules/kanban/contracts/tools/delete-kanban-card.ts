import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const deleteKanbanCard = defineTool({
  name: "delete_kanban_card",
  description: "Permanently delete one card. Returns { message }.",
  inputSchema: z.object({
    card_id: z
      .string()
      .uuid()
      .describe("Exact card ID returned by get_kanban_board"),
  }),
  mutating: true,
  external: {
    topic: ToolTopic.Kanban,
    risk: ToolRisk.Destructive,
    isExternalOnly: true,
  },
});
