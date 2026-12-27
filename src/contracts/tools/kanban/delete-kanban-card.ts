import { z } from "zod";

export const DeleteKanbanCardToolDTO = z.object({
  card_id: z
    .string()
    .uuid()
    .describe("Exact card ID returned by get_kanban_board"),
});

export type DeleteKanbanCardToolDTO = z.infer<typeof DeleteKanbanCardToolDTO>;
