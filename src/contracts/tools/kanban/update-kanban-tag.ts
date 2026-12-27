import { z } from "zod";
import { MAX_KANBAN_TAG_NAME_LENGTH } from "~/domain/kanban/kanban-tag";
import { KanbanTagColor } from "~/domain/kanban/kanban-tag-color";

export const UpdateKanbanTagToolDTO = z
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
  );

export type UpdateKanbanTagToolDTO = z.infer<typeof UpdateKanbanTagToolDTO>;
