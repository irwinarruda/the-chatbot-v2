import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";
import {
  MAX_KANBAN_CARD_DESCRIPTION_LENGTH,
  MAX_KANBAN_CARD_TITLE_LENGTH,
} from "~/modules/kanban/domain/kanban-card";
import { KanbanCardPlacement } from "~/modules/kanban/domain/kanban-commands";

export const createKanbanCard = defineTool({
  name: "create_kanban_card",
  description: [
    "Create one card in a column of the Kanban board, optionally with tags (labels) and a due date.",
    "Tags must already exist: reuse one from get_kanban_board, or call create_kanban_tag first.",
    "Returns { message, card }.",
  ].join("\n"),
  inputSchema: z.object({
    column_id: z
      .string()
      .uuid()
      .describe("Exact ID of the target column returned by get_kanban_board"),
    title: z
      .string()
      .trim()
      .min(1)
      .max(MAX_KANBAN_CARD_TITLE_LENGTH)
      .describe("Short card title"),
    description: z
      .string()
      .max(MAX_KANBAN_CARD_DESCRIPTION_LENGTH)
      .describe("Optional details in standard Markdown")
      .optional(),
    due_date: z.iso.date().describe("Optional ISO-8601 due date").optional(),
    tag_ids: z
      .array(z.string().uuid())
      .describe(
        "Optional exact tag IDs returned by get_kanban_board or create_kanban_tag",
      )
      .optional(),
    placement: z
      .enum(KanbanCardPlacement)
      .describe("Where the card lands in the column. Omit it for the bottom")
      .optional(),
  }),
  mutating: true,
  external: {
    topic: ToolTopic.Kanban,
    risk: ToolRisk.Write,
    isExternalOnly: true,
  },
});
