import type {
  KanbanBoardResponseDTO,
  KanbanCardItemResponseDTO,
  KanbanCardPositionResponseDTO,
  KanbanCardResponseDTO,
  KanbanColumnResponseDTO,
  KanbanTagResponseDTO,
} from "~/modules/kanban/contracts/http/kanban";

export function withKanbanColumn(
  board: KanbanBoardResponseDTO,
  column: KanbanColumnResponseDTO,
): KanbanBoardResponseDTO {
  return { ...board, columns: upsert(board.columns, column) };
}

export function withoutKanbanColumn(
  board: KanbanBoardResponseDTO,
  columnId: string,
  remainingColumns: KanbanColumnResponseDTO[],
): KanbanBoardResponseDTO {
  return {
    ...board,
    columns: remainingColumns,
    cards: board.cards.filter((card) => card.columnId !== columnId),
  };
}

export function withKanbanTag(
  board: KanbanBoardResponseDTO,
  tag: KanbanTagResponseDTO,
): KanbanBoardResponseDTO {
  return {
    ...board,
    tags: upsert(board.tags, tag).sort((first, second) =>
      first.name.localeCompare(second.name, undefined, { sensitivity: "base" }),
    ),
  };
}

export function withoutKanbanTag(
  board: KanbanBoardResponseDTO,
  tagId: string,
): KanbanBoardResponseDTO {
  return {
    ...board,
    tags: board.tags.filter((tag) => tag.id !== tagId),
    cards: board.cards.map((card) => ({
      ...card,
      tagIds: card.tagIds.filter((id) => id !== tagId),
    })),
  };
}

export function withKanbanCard(
  board: KanbanBoardResponseDTO,
  { card, positions }: KanbanCardItemResponseDTO,
): KanbanBoardResponseDTO {
  return withKanbanCardPositions(
    { ...board, cards: upsert(board.cards, card) },
    positions,
  );
}

export function withoutKanbanCard(
  board: KanbanBoardResponseDTO,
  cardId: string,
  positions: KanbanCardPositionResponseDTO[],
): KanbanBoardResponseDTO {
  return withKanbanCardPositions(
    { ...board, cards: board.cards.filter((card) => card.id !== cardId) },
    positions,
  );
}

export function withKanbanCardPositions(
  board: KanbanBoardResponseDTO,
  positions: KanbanCardPositionResponseDTO[],
): KanbanBoardResponseDTO {
  const byId = new Map(positions.map((item) => [item.id, item]));
  return {
    ...board,
    cards: board.cards.map((card) => {
      const next = byId.get(card.id);
      if (
        !next ||
        (next.columnId === card.columnId && next.position === card.position)
      ) {
        return card;
      }
      return { ...card, ...next };
    }),
  };
}

export function sortKanbanColumns(
  columns: KanbanColumnResponseDTO[],
): KanbanColumnResponseDTO[] {
  return [...columns].sort((first, second) => first.position - second.position);
}

export function getColumnCards(
  cards: KanbanCardResponseDTO[],
  columnId: string,
): KanbanCardResponseDTO[] {
  return cards
    .filter((card) => card.columnId === columnId)
    .sort((first, second) => first.position - second.position);
}

export function applyKanbanColumnReorder(
  columns: KanbanColumnResponseDTO[],
  orderedIds: string[],
): KanbanColumnResponseDTO[] {
  const byId = new Map(columns.map((column) => [column.id, column]));
  const reordered: KanbanColumnResponseDTO[] = [];
  for (const id of orderedIds) {
    const column = byId.get(id);
    if (!column) continue;
    reordered.push({ ...column, position: reordered.length });
  }
  return reordered;
}

export function applyKanbanCardMove(
  cards: KanbanCardResponseDTO[],
  cardId: string,
  targetColumnId: string,
  targetPosition: number,
): KanbanCardResponseDTO[] {
  const moving = cards.find((card) => card.id === cardId);
  if (!moving) return cards;
  const otherCards = cards.filter((card) => card.id !== cardId);
  const targetCards = getColumnCards(otherCards, targetColumnId);
  const targetIndex = Math.max(0, Math.min(targetPosition, targetCards.length));
  targetCards.splice(targetIndex, 0, { ...moving, columnId: targetColumnId });
  const changedColumns = [targetCards];
  if (moving.columnId !== targetColumnId) {
    changedColumns.push(getColumnCards(otherCards, moving.columnId));
  }
  const reindexed = new Map(
    changedColumns.flatMap((columnCards) =>
      columnCards.map((card, position) => [card.id, { ...card, position }]),
    ),
  );
  return cards.map((card) => reindexed.get(card.id) ?? card);
}

export function resolveUnfilteredCardPosition(
  allCards: KanbanCardResponseDTO[],
  targetColumnId: string,
  activeCardId: string,
  overCardId?: string,
  isAfterOverCard = false,
): number {
  const targetUnfiltered = getColumnCards(allCards, targetColumnId).filter(
    (card) => card.id !== activeCardId,
  );
  if (!overCardId) return targetUnfiltered.length;
  const overIndex = targetUnfiltered.findIndex(
    (card) => card.id === overCardId,
  );
  if (overIndex < 0) return targetUnfiltered.length;
  return isAfterOverCard ? overIndex + 1 : overIndex;
}

export function resolveKanbanDropTarget({
  activeCardId,
  allCards,
  hasActiveFilters,
  originColumnId,
  originPosition,
  originVisibleIndex,
  workingCards,
}: {
  activeCardId: string;
  allCards: KanbanCardResponseDTO[];
  hasActiveFilters: boolean;
  originColumnId: string;
  originPosition: number;
  originVisibleIndex: number;
  workingCards: KanbanCardResponseDTO[];
}): { columnId: string; position: number } | undefined {
  const movedCard = workingCards.find((card) => card.id === activeCardId);
  if (!movedCard) return undefined;
  const targetColumnId = movedCard.columnId;
  const targetVisibleCards = getColumnCards(workingCards, targetColumnId);
  const visibleIndex = targetVisibleCards.findIndex(
    (card) => card.id === activeCardId,
  );
  if (visibleIndex < 0) return undefined;
  if (
    targetColumnId === originColumnId &&
    visibleIndex === originVisibleIndex
  ) {
    return undefined;
  }
  let targetPosition = visibleIndex;
  if (hasActiveFilters) {
    const nextVisibleCard = targetVisibleCards.at(visibleIndex + 1);
    const neighbor = nextVisibleCard ?? targetVisibleCards[visibleIndex - 1];
    targetPosition = resolveUnfilteredCardPosition(
      allCards,
      targetColumnId,
      activeCardId,
      neighbor?.id,
      !nextVisibleCard,
    );
  }
  if (targetColumnId === originColumnId && targetPosition === originPosition) {
    return undefined;
  }
  return { columnId: targetColumnId, position: targetPosition };
}

function upsert<T extends { id: string }>(items: T[], item: T): T[] {
  if (!items.some(({ id }) => id === item.id)) return [...items, item];
  return items.map((existing) => (existing.id === item.id ? item : existing));
}
