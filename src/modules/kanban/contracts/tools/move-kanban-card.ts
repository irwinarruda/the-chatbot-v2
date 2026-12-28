import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const moveKanbanCard = defineTool({
  name: "move_kanban_card",
  description: [
    "Move one card to another column, or to another position in its own column. The other cards make room for it.",
    "Returns { message, card: { id, columnId, position } } with the final position.",
  ].join("\n"),
  inputSchema: z.object({
    card_id: z
      .string()
      .uuid()
      .describe("Exact card ID returned by get_kanban_board"),
    column_id: z
      .string()
      .uuid()
      .describe(
        "Exact ID of the target column. Send the card's own column to only reorder it",
      ),
    position: z
      .number()
      .int()
      .min(0)
      .describe(
        "Position in the target column, where 0 is the top. A number past the last card means the bottom",
      ),
  }),
  mutating: true,
  external: {
    topic: ToolTopic.Kanban,
    risk: ToolRisk.Write,
    isExternalOnly: true,
  },
});
