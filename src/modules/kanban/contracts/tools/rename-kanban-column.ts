import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";
import { MAX_KANBAN_COLUMN_NAME_LENGTH } from "~/modules/kanban/domain/kanban-column";

export const renameKanbanColumn = defineTool({
  name: "rename_kanban_column",
  description: "Rename one column. Returns { message, column }.",
  inputSchema: z.object({
    column_id: z
      .string()
      .uuid()
      .describe("Exact column ID returned by get_kanban_board"),
    name: z
      .string()
      .trim()
      .min(1)
      .max(MAX_KANBAN_COLUMN_NAME_LENGTH)
      .describe("New column name"),
  }),
  mutating: true,
  external: {
    topic: ToolTopic.Kanban,
    risk: ToolRisk.Write,
    isExternalOnly: true,
  },
});
