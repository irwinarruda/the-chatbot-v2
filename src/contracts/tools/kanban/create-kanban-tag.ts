import { z } from "zod";
import { MAX_KANBAN_TAG_NAME_LENGTH } from "~/domain/kanban/kanban-tag";
import { KanbanTagColor } from "~/domain/kanban/kanban-tag-color";

export const CreateKanbanTagToolDTO = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(MAX_KANBAN_TAG_NAME_LENGTH)
    .describe("Tag name, unique on the board ignoring case"),
  color: z.enum(KanbanTagColor).describe("Tag color"),
});

export type CreateKanbanTagToolDTO = z.infer<typeof CreateKanbanTagToolDTO>;
