import type { KanbanBoardSnapshotDTO } from "~/modules/kanban/domain/kanban-commands";
import type { KanbanBoardResponseDTO } from "./kanban";

export function toKanbanBoardResponse({
  board,
  columns,
  tags,
  cards,
}: KanbanBoardSnapshotDTO): KanbanBoardResponseDTO {
  return {
    ...board.toJSON(),
    columns: columns.map((column) => column.toJSON()),
    tags: tags.map((tag) => tag.toJSON()),
    cards: cards.map((card) => card.toJSON()),
  };
}
