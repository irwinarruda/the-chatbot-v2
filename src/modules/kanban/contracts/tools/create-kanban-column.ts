import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";
import { MAX_KANBAN_COLUMN_NAME_LENGTH } from "~/modules/kanban/domain/kanban-column";

export const createKanbanColumn = defineTool({
  name: "create_kanban_column",
  description:
    "Create one column at the right end of the board. Returns { message, column }.",
  inputSchema: z.object({
    name: z
      .string()
      .trim()
      .min(1)
      .max(MAX_KANBAN_COLUMN_NAME_LENGTH)
      .describe("Column name"),
  }),
  mutating: true,
  external: {
    topic: ToolTopic.Kanban,
    risk: ToolRisk.Write,
    isExternalOnly: true,
  },
});
