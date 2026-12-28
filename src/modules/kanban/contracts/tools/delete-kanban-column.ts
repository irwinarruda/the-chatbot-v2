import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const deleteKanbanColumn = defineTool({
  name: "delete_kanban_column",
  description: [
    "Permanently delete one column and every card in it.",
    "To keep the cards, move them to another column first. Tell the user how many cards will be lost before confirming.",
    "Returns { message, columns } with the columns that remain.",
  ].join("\n"),
  inputSchema: z.object({
    column_id: z
      .string()
      .uuid()
      .describe("Exact column ID returned by get_kanban_board"),
  }),
  mutating: true,
  external: {
    topic: ToolTopic.Kanban,
    risk: ToolRisk.Destructive,
    isExternalOnly: true,
  },
});
