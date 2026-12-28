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

export interface KanbanBoardSnapshotDTO {
  board: KanbanBoard;
  columns: KanbanColumn[];
  tags: KanbanTag[];
  cards: KanbanCard[];
}

export interface KanbanCardPositionDTO {
  id: string;
  columnId: string;
  position: number;
}

export interface KanbanCardChangeDTO {
  card: KanbanCard;
  positions: KanbanCardPositionDTO[];
}

export interface CreateKanbanTagDTO {
  idUser: string;
  name: string;
  color: KanbanTagColor;
}

export interface UpdateKanbanTagDTO {
  idUser: string;
  id: string;
  name?: string;
  color?: KanbanTagColor;
}

export interface CreateKanbanCardDTO {
  idUser: string;
  columnId: string;
  title: string;
  description?: string;
  dueDate?: Date;
  tagIds?: string[];
  placement?: KanbanCardPlacement;
}

export interface UpdateKanbanCardDTO {
  idUser: string;
  id: string;
  title?: string;
  description?: string;
  dueDate?: Date | null;
  columnId?: string;
  tagIds?: string[];
}

export interface MoveKanbanCardDTO {
  idUser: string;
  id: string;
  columnId: string;
  position: number;
}
