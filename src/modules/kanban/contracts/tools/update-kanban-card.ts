import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";
import {
  MAX_KANBAN_CARD_DESCRIPTION_LENGTH,
  MAX_KANBAN_CARD_TITLE_LENGTH,
} from "~/modules/kanban/domain/kanban-card";

export const updateKanbanCard = defineTool({
  name: "update_kanban_card",
  description: [
    "Change one card: its title, description, due date or tags. Send only the fields that change.",
    "description and tag_ids replace everything, so read the board first and include what must stay.",
    "Use move_kanban_card to change its column or position.",
    "Returns { message, card }.",
  ].join("\n"),
  inputSchema: z
    .object({
      card_id: z
        .string()
        .uuid()
        .describe("Exact card ID returned by get_kanban_board"),
      title: z
        .string()
        .trim()
        .min(1)
        .max(MAX_KANBAN_CARD_TITLE_LENGTH)
        .describe("New card title")
        .optional(),
      description: z
        .string()
        .max(MAX_KANBAN_CARD_DESCRIPTION_LENGTH)
        .describe(
          "Complete new Markdown description. Send an empty string to clear it",
        )
        .optional(),
      due_date: z.iso.date().describe("New ISO-8601 due date").optional(),
      clear_due_date: z
        .boolean()
        .describe("Set true to remove the due date")
        .optional(),
      tag_ids: z
        .array(z.string().uuid())
        .describe(
          "Complete new set of tag IDs, including the ones to keep. Send an empty array to remove every tag",
        )
        .optional(),
    })
    .refine(
      (input) =>
        input.title !== undefined ||
        input.description !== undefined ||
        input.due_date !== undefined ||
        input.clear_due_date === true ||
        input.tag_ids !== undefined,
      "Send at least one field to change",
    )
    .refine(
      (input) => !(input.due_date && input.clear_due_date),
      "Send due_date or clear_due_date, not both",
    ),
  mutating: true,
  external: {
    topic: ToolTopic.Kanban,
    risk: ToolRisk.Write,
    isExternalOnly: true,
  },
});
