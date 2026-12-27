import { z } from "zod";

export const ReorderKanbanColumnsToolDTO = z.object({
  column_ids: z
    .array(z.string().uuid())
    .min(1)
    .describe(
      "Every column ID of the board exactly once, in the new order from left to right",
    ),
});

export type ReorderKanbanColumnsToolDTO = z.infer<
  typeof ReorderKanbanColumnsToolDTO
>;
