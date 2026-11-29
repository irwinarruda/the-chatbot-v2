import type { KanbanCard } from "~/domain/kanban/kanban-card";
import type { KanbanColumn } from "~/domain/kanban/kanban-column";
import type { KanbanBoardSnapshotDTO } from "~/domain/kanban/kanban-commands";
import type { KanbanTag } from "~/domain/kanban/kanban-tag";
import {
  KanbanBoardResponseDTO,
  KanbanCardResponseDTO,
  KanbanColumnResponseDTO,
  KanbanTagResponseDTO,
} from "./kanban";

export function toKanbanDueDate(value: string): Date {
  return new Date(`${value}T12:00:00.000Z`);
}

export function toKanbanColumnResponse(
  column: KanbanColumn,
): KanbanColumnResponseDTO {
  return KanbanColumnResponseDTO.parse(column.toJSON());
}

export function toKanbanTagResponse(tag: KanbanTag): KanbanTagResponseDTO {
  return KanbanTagResponseDTO.parse(tag.toJSON());
}

export function toKanbanCardResponse(card: KanbanCard): KanbanCardResponseDTO {
  return KanbanCardResponseDTO.parse(card.toJSON());
}

export function toKanbanBoardResponse(
  snapshot: KanbanBoardSnapshotDTO,
): KanbanBoardResponseDTO {
  return KanbanBoardResponseDTO.parse({
    ...snapshot.board.toJSON(),
    columns: snapshot.columns.map(toKanbanColumnResponse),
    tags: snapshot.tags.map(toKanbanTagResponse),
    cards: snapshot.cards.map(toKanbanCardResponse),
  });
}
