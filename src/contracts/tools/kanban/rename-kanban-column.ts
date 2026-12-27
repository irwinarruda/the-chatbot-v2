import { z } from "zod";
import { MAX_KANBAN_COLUMN_NAME_LENGTH } from "~/domain/kanban/kanban-column";

export const RenameKanbanColumnToolDTO = z.object({
  column_id: z
    .string()
    .uuid()
    .describe("Exact column ID returned by get_kanban_board"),
  name: z
    .string()
    .trim()
    .min(1)
    .max(MAX_KANBAN_COLUMN_NAME_LENGTH)
    .describe("New column name"),
});

export type RenameKanbanColumnToolDTO = z.infer<
  typeof RenameKanbanColumnToolDTO
>;
