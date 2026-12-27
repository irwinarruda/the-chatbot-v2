import { z } from "zod";

export const MoveKanbanCardToolDTO = z.object({
  card_id: z
    .string()
    .uuid()
    .describe("Exact card ID returned by get_kanban_board"),
  column_id: z
    .string()
    .uuid()
    .describe(
      "Exact ID of the target column. Send the card's own column to only reorder it",
    ),
  position: z
    .number()
    .int()
    .min(0)
    .describe(
      "Position in the target column, where 0 is the top. A number past the last card means the bottom",
    ),
});

export type MoveKanbanCardToolDTO = z.infer<typeof MoveKanbanCardToolDTO>;
