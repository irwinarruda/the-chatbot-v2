import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const reorderKanbanColumns = defineTool({
  name: "reorder_kanban_columns",
  description:
    "Change the order of the columns by sending every column ID in the new order. Returns { message, columns }.",
  inputSchema: z.object({
    column_ids: z
      .array(z.string().uuid())
      .min(1)
      .describe(
        "Every column ID of the board exactly once, in the new order from left to right",
      ),
  }),
  mutating: true,
  external: {
    topic: ToolTopic.Kanban,
    risk: ToolRisk.Write,
    isExternalOnly: true,
  },
});
