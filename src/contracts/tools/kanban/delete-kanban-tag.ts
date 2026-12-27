import { z } from "zod";

export const DeleteKanbanTagToolDTO = z.object({
  tag_id: z
    .string()
    .uuid()
    .describe("Exact tag ID returned by get_kanban_board"),
});

export type DeleteKanbanTagToolDTO = z.infer<typeof DeleteKanbanTagToolDTO>;
