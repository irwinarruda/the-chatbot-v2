import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const getKanbanBoard = defineTool({
  name: "get_kanban_board",
  description: [
    "Read the user's whole Kanban board: columns from left to right, tags (the labels of a card) and cards with their Markdown description.",
    "Use this first to find the exact IDs every other Kanban operation needs.",
    "Each card points to its column with columnId and to its tags with tagIds. position 0 is the first column or the top card.",
    "Returns { board: { id, name, columns, tags, cards } }.",
  ].join("\n"),
  inputSchema: z.object({}),
  mutating: false,
  external: {
    topic: ToolTopic.Kanban,
    risk: ToolRisk.Read,
    isExternalOnly: true,
  },
});
