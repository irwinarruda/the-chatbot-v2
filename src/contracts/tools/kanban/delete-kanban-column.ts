import { z } from "zod";

export const DeleteKanbanColumnToolDTO = z.object({
  column_id: z
    .string()
    .uuid()
    .describe("Exact column ID returned by get_kanban_board"),
});

export type DeleteKanbanColumnToolDTO = z.infer<
  typeof DeleteKanbanColumnToolDTO
>;
