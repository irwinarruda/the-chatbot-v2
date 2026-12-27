import { z } from "zod";
import { MAX_KANBAN_COLUMN_NAME_LENGTH } from "~/domain/kanban/kanban-column";

export const CreateKanbanColumnToolDTO = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(MAX_KANBAN_COLUMN_NAME_LENGTH)
    .describe("Column name"),
});

export type CreateKanbanColumnToolDTO = z.infer<
  typeof CreateKanbanColumnToolDTO
>;
