import type { KanbanBoard } from "./kanban-board";
import type { KanbanCard } from "./kanban-card";
import type { KanbanColumn } from "./kanban-column";
import type { KanbanTag } from "./kanban-tag";
import type { KanbanTagColor } from "./kanban-tag-color";

export const KanbanCardPlacement = {
  Top: "top",
  Bottom: "bottom",
} as const;

export type KanbanCardPlacement = ValueOf<typeof KanbanCardPlacement>;

export type KanbanBoardSnapshotDTO = {
  board: KanbanBoard;
  columns: KanbanColumn[];
  tags: KanbanTag[];
  cards: KanbanCard[];
};

export type KanbanCardPositionDTO = {
  id: string;
  columnId: string;
  position: number;
};

export type KanbanCardChangeDTO = {
  card: KanbanCard;
  positions: KanbanCardPositionDTO[];
};

export type CreateKanbanTagDTO = {
  idUser: string;
  name: string;
  color: KanbanTagColor;
};

export type UpdateKanbanTagDTO = {
  idUser: string;
  id: string;
  name?: string;
  color?: KanbanTagColor;
};

export type CreateKanbanCardDTO = {
  idUser: string;
  columnId: string;
  title: string;
  description?: string;
  dueDate?: Date;
  tagIds?: string[];
  placement?: KanbanCardPlacement;
};

export type UpdateKanbanCardDTO = {
  idUser: string;
  id: string;
  title?: string;
  description?: string;
  dueDate?: Date | null;
  columnId?: string;
  tagIds?: string[];
};

export type MoveKanbanCardDTO = {
  idUser: string;
  id: string;
  columnId: string;
  position: number;
};
