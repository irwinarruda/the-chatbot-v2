import type {
  KanbanCardPositionResponseDTO,
  KanbanCardResponseDTO,
  KanbanColumnResponseDTO,
} from "~/contracts/http/kanban/kanban";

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
  const sourceColumnId = moving.columnId;
  const updatedCard: KanbanCardResponseDTO = {
    ...moving,
    columnId: targetColumnId,
  };
  if (sourceColumnId === targetColumnId) {
    const siblings = getColumnCards(cards, sourceColumnId).filter(
      (card) => card.id !== cardId,
    );
    const clampedIndex = Math.max(0, Math.min(targetPosition, siblings.length));
    siblings.splice(clampedIndex, 0, updatedCard);
    const reindexed = new Map(
      siblings.map((card, index) => [card.id, { ...card, position: index }]),
    );
    return cards.map((card) => reindexed.get(card.id) ?? card);
  }
  const sourceSiblings = getColumnCards(cards, sourceColumnId).filter(
    (card) => card.id !== cardId,
  );
  const targetSiblings = getColumnCards(cards, targetColumnId).filter(
    (card) => card.id !== cardId,
  );
  const clampedIndex = Math.max(
    0,
    Math.min(targetPosition, targetSiblings.length),
  );
  targetSiblings.splice(clampedIndex, 0, updatedCard);
  const reindexed = new Map<string, KanbanCardResponseDTO>();
  sourceSiblings.forEach((card, index) => {
    reindexed.set(card.id, { ...card, position: index });
  });
  targetSiblings.forEach((card, index) => {
    reindexed.set(card.id, { ...card, position: index });
  });
  return cards.map((card) => reindexed.get(card.id) ?? card);
}

export function resolveUnfilteredCardPosition(
  allCards: KanbanCardResponseDTO[],
  targetColumnId: string,
  activeCardId: string,
  overCardId?: string,
  placeAfter = false,
): number {
  const targetUnfiltered = getColumnCards(allCards, targetColumnId).filter(
    (card) => card.id !== activeCardId,
  );
  if (!overCardId) return targetUnfiltered.length;
  const overIndex = targetUnfiltered.findIndex(
    (card) => card.id === overCardId,
  );
  if (overIndex < 0) return targetUnfiltered.length;
  return placeAfter ? overIndex + 1 : overIndex;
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
    const nextVisibleNeighbor = targetVisibleCards[visibleIndex + 1];
    const previousVisibleNeighbor = targetVisibleCards[visibleIndex - 1];
    if (nextVisibleNeighbor) {
      targetPosition = resolveUnfilteredCardPosition(
        allCards,
        targetColumnId,
        activeCardId,
        nextVisibleNeighbor.id,
        false,
      );
    } else if (previousVisibleNeighbor) {
      targetPosition = resolveUnfilteredCardPosition(
        allCards,
        targetColumnId,
        activeCardId,
        previousVisibleNeighbor.id,
        true,
      );
    } else {
      targetPosition = resolveUnfilteredCardPosition(
        allCards,
        targetColumnId,
        activeCardId,
      );
    }
  }
  if (targetColumnId === originColumnId && targetPosition === originPosition) {
    return undefined;
  }
  return { columnId: targetColumnId, position: targetPosition };
}

export function applyKanbanCardPositions(
  cards: KanbanCardResponseDTO[],
  positions: KanbanCardPositionResponseDTO[],
): KanbanCardResponseDTO[] {
  const byId = new Map(positions.map((item) => [item.id, item]));
  return cards.map((card) => {
    const next = byId.get(card.id);
    if (
      !next ||
      (next.columnId === card.columnId && next.position === card.position)
    ) {
      return card;
    }
    return { ...card, ...next };
  });
}

export function upsertKanbanCard(
  cards: KanbanCardResponseDTO[],
  card: KanbanCardResponseDTO,
): KanbanCardResponseDTO[] {
  if (!cards.some((item) => item.id === card.id)) return [...cards, card];
  return cards.map((item) => (item.id === card.id ? card : item));
}
