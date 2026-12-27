import { z } from "zod";
import {
  MAX_KANBAN_CARD_DESCRIPTION_LENGTH,
  MAX_KANBAN_CARD_TITLE_LENGTH,
} from "~/domain/kanban/kanban-card";
import { KanbanCardPlacement } from "~/domain/kanban/kanban-commands";

export const CreateKanbanCardToolDTO = z.object({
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
});

export type CreateKanbanCardToolDTO = z.infer<typeof CreateKanbanCardToolDTO>;
