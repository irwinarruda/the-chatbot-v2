import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";
import { MAX_KANBAN_TAG_NAME_LENGTH } from "~/modules/kanban/domain/kanban-tag";
import { KanbanTagColor } from "~/modules/kanban/domain/kanban-tag-color";

export const createKanbanTag = defineTool({
  name: "create_kanban_tag",
  description: [
    "Create one tag (a colored label) on the board, so cards can use it.",
    "Check get_kanban_board first: two tags cannot have the same name.",
    "Returns { message, tag }.",
  ].join("\n"),
  inputSchema: z.object({
    name: z
      .string()
      .trim()
      .min(1)
      .max(MAX_KANBAN_TAG_NAME_LENGTH)
      .describe("Tag name, unique on the board ignoring case"),
    color: z.enum(KanbanTagColor).describe("Tag color"),
  }),
  mutating: true,
  external: {
    topic: ToolTopic.Kanban,
    risk: ToolRisk.Write,
    isExternalOnly: true,
  },
});
