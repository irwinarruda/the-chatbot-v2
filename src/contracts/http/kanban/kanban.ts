import { z } from "zod";
import {
  MAX_KANBAN_CARD_DESCRIPTION_LENGTH,
  MAX_KANBAN_CARD_TITLE_LENGTH,
} from "~/domain/kanban/kanban-card";
import { MAX_KANBAN_COLUMN_NAME_LENGTH } from "~/domain/kanban/kanban-column";
import { MAX_KANBAN_TAG_NAME_LENGTH } from "~/domain/kanban/kanban-tag";
import { KanbanTagColor } from "~/domain/kanban/kanban-tag-color";

export const KanbanTagColorDTO = z.enum([
  KanbanTagColor.Neutral,
  KanbanTagColor.Blue,
  KanbanTagColor.Green,
  KanbanTagColor.Amber,
  KanbanTagColor.Red,
  KanbanTagColor.Teal,
  KanbanTagColor.Purple,
]);
export type KanbanTagColorDTO = z.infer<typeof KanbanTagColorDTO>;

export const KanbanCardPlacementDTO = z.enum(["top", "bottom"]);
export type KanbanCardPlacementDTO = z.infer<typeof KanbanCardPlacementDTO>;

export const KanbanColumnResponseDTO = z.object({
  id: z.string().uuid(),
  name: z.string(),
  position: z.number().int().min(0),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type KanbanColumnResponseDTO = z.infer<typeof KanbanColumnResponseDTO>;

export const KanbanTagResponseDTO = z.object({
  id: z.string().uuid(),
  name: z.string(),
  color: KanbanTagColorDTO,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type KanbanTagResponseDTO = z.infer<typeof KanbanTagResponseDTO>;

export const KanbanCardResponseDTO = z.object({
  id: z.string().uuid(),
  columnId: z.string().uuid(),
  title: z.string(),
  description: z.string(),
  dueDate: z.iso.datetime().optional(),
  position: z.number().int().min(0),
  tagIds: z.array(z.string().uuid()),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type KanbanCardResponseDTO = z.infer<typeof KanbanCardResponseDTO>;

export const KanbanBoardResponseDTO = z.object({
  id: z.string().uuid(),
  name: z.string(),
  columns: z.array(KanbanColumnResponseDTO),
  tags: z.array(KanbanTagResponseDTO),
  cards: z.array(KanbanCardResponseDTO),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type KanbanBoardResponseDTO = z.infer<typeof KanbanBoardResponseDTO>;

export const KanbanBoardItemResponseDTO = z.object({
  board: KanbanBoardResponseDTO,
});
export type KanbanBoardItemResponseDTO = z.infer<
  typeof KanbanBoardItemResponseDTO
>;

export const KanbanColumnItemResponseDTO = z.object({
  column: KanbanColumnResponseDTO,
});
export type KanbanColumnItemResponseDTO = z.infer<
  typeof KanbanColumnItemResponseDTO
>;

export const KanbanColumnsResponseDTO = z.object({
  columns: z.array(KanbanColumnResponseDTO),
});
export type KanbanColumnsResponseDTO = z.infer<typeof KanbanColumnsResponseDTO>;

export const KanbanTagItemResponseDTO = z.object({
  tag: KanbanTagResponseDTO,
});
export type KanbanTagItemResponseDTO = z.infer<typeof KanbanTagItemResponseDTO>;

export const KanbanCardPositionResponseDTO = KanbanCardResponseDTO.pick({
  id: true,
  columnId: true,
  position: true,
});
export type KanbanCardPositionResponseDTO = z.infer<
  typeof KanbanCardPositionResponseDTO
>;

export const KanbanCardItemResponseDTO = z.object({
  card: KanbanCardResponseDTO,
  positions: z.array(KanbanCardPositionResponseDTO),
});
export type KanbanCardItemResponseDTO = z.infer<
  typeof KanbanCardItemResponseDTO
>;

export const KanbanCardPositionsResponseDTO = z.object({
  positions: z.array(KanbanCardPositionResponseDTO),
});
export type KanbanCardPositionsResponseDTO = z.infer<
  typeof KanbanCardPositionsResponseDTO
>;

export const CreateKanbanColumnRequestDTO = z.object({
  name: z.string().trim().min(1).max(MAX_KANBAN_COLUMN_NAME_LENGTH),
});
export type CreateKanbanColumnRequestDTO = z.infer<
  typeof CreateKanbanColumnRequestDTO
>;

export const UpdateKanbanColumnRequestDTO = z.object({
  name: z.string().trim().min(1).max(MAX_KANBAN_COLUMN_NAME_LENGTH),
});
export type UpdateKanbanColumnRequestDTO = z.infer<
  typeof UpdateKanbanColumnRequestDTO
>;

export const ReorderKanbanColumnsRequestDTO = z.object({
  columnIds: z.array(z.string().uuid()).min(1),
});
export type ReorderKanbanColumnsRequestDTO = z.infer<
  typeof ReorderKanbanColumnsRequestDTO
>;

export const CreateKanbanTagRequestDTO = z.object({
  name: z.string().trim().min(1).max(MAX_KANBAN_TAG_NAME_LENGTH),
  color: KanbanTagColorDTO,
});
export type CreateKanbanTagRequestDTO = z.infer<
  typeof CreateKanbanTagRequestDTO
>;

export const UpdateKanbanTagRequestDTO = z.object({
  name: z.string().trim().min(1).max(MAX_KANBAN_TAG_NAME_LENGTH).optional(),
  color: KanbanTagColorDTO.optional(),
});
export type UpdateKanbanTagRequestDTO = z.infer<
  typeof UpdateKanbanTagRequestDTO
>;

export const CreateKanbanCardRequestDTO = z.object({
  columnId: z.string().uuid(),
  title: z.string().trim().min(1).max(MAX_KANBAN_CARD_TITLE_LENGTH),
  description: z.string().max(MAX_KANBAN_CARD_DESCRIPTION_LENGTH).optional(),
  dueDate: z.iso.date().optional(),
  tagIds: z.array(z.string().uuid()).optional(),
  placement: KanbanCardPlacementDTO.optional(),
});
export type CreateKanbanCardRequestDTO = z.infer<
  typeof CreateKanbanCardRequestDTO
>;

export const UpdateKanbanCardRequestDTO = z.object({
  title: z.string().trim().min(1).max(MAX_KANBAN_CARD_TITLE_LENGTH).optional(),
  description: z.string().max(MAX_KANBAN_CARD_DESCRIPTION_LENGTH).optional(),
  dueDate: z.iso.date().nullable().optional(),
  columnId: z.string().uuid().optional(),
  tagIds: z.array(z.string().uuid()).optional(),
});
export type UpdateKanbanCardRequestDTO = z.infer<
  typeof UpdateKanbanCardRequestDTO
>;

export const MoveKanbanCardRequestDTO = z.object({
  columnId: z.string().uuid(),
  position: z.number().int().min(0),
});
export type MoveKanbanCardRequestDTO = z.infer<typeof MoveKanbanCardRequestDTO>;
