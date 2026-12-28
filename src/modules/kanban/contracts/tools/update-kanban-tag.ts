import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";
import { MAX_KANBAN_TAG_NAME_LENGTH } from "~/modules/kanban/domain/kanban-tag";
import { KanbanTagColor } from "~/modules/kanban/domain/kanban-tag-color";

export const updateKanbanTag = defineTool({
  name: "update_kanban_tag",
  description:
    "Rename or recolor one tag on every card that uses it. Returns { message, tag }.",
  inputSchema: z
    .object({
      tag_id: z
        .string()
        .uuid()
        .describe("Exact tag ID returned by get_kanban_board"),
      name: z
        .string()
        .trim()
        .min(1)
        .max(MAX_KANBAN_TAG_NAME_LENGTH)
        .describe("New tag name, unique on the board ignoring case")
        .optional(),
      color: z.enum(KanbanTagColor).describe("New tag color").optional(),
    })
    .refine(
      (input) => input.name !== undefined || input.color !== undefined,
      "Send at least one field to change",
    ),
  mutating: true,
  external: {
    topic: ToolTopic.Kanban,
    risk: ToolRisk.Write,
    isExternalOnly: true,
  },
});
