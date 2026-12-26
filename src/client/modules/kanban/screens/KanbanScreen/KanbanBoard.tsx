import {
  type Announcements,
  type CollisionDetection,
  closestCenter,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  type DropAnimation,
  defaultDropAnimationSideEffects,
  getFirstCollision,
  KeyboardCode,
  type KeyboardCoordinateGetter,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  rectIntersection,
  TouchSensor,
  type UniqueIdentifier,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  horizontalListSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { Plus, X } from "lucide-react";
import {
  type KeyboardEvent,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  applyKanbanCardMove,
  getColumnCards,
  resolveKanbanDropTarget,
} from "~/client/modules/kanban/parsers/KanbanBoardOrder";
import { Button } from "~/client/shared/components/ui/button";
import { Input } from "~/client/shared/components/ui/input";
import { cn } from "~/client/shared/components/ui/lib/utils";
import type { Dictionary, Locale } from "~/client/shared/i18n/dictionary";
import type {
  KanbanCardPlacementDTO,
  KanbanCardResponseDTO,
  KanbanColumnResponseDTO,
  KanbanTagResponseDTO,
} from "~/contracts/http/kanban/kanban";
import { KanbanCardSurface } from "./KanbanCardItem";
import { KanbanColumnOverlay, KanbanColumnView } from "./KanbanColumnView";

type ActiveDragItem =
  { type: "column"; id: string } | { type: "card"; id: string };

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

const DROP_ANIMATION: DropAnimation = {
  duration: 240,
  easing: "cubic-bezier(0.22, 1, 0.36, 1)",
  sideEffects: defaultDropAnimationSideEffects({
    styles: {
      active: {
        opacity: "0.35",
      },
    },
  }),
};

function subscribeReducedMotion(onChange: () => void) {
  const mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY);
  mediaQuery.addEventListener("change", onChange);
  return () => mediaQuery.removeEventListener("change", onChange);
}

function getReducedMotionSnapshot() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function getReducedMotionServerSnapshot() {
  return false;
}

const kanbanKeyboardCoordinateGetter: KeyboardCoordinateGetter = (
  event,
  args,
) => {
  const { context } = args;
  const activeType = context.active?.data.current?.type;
  if (activeType !== "card") {
    return sortableKeyboardCoordinates(event, args);
  }
  const { code } = event;
  if (code !== KeyboardCode.Left && code !== KeyboardCode.Right) {
    return sortableKeyboardCoordinates(event, args);
  }
  const activeRect = context.active?.rect.current.translated;
  if (!activeRect) return sortableKeyboardCoordinates(event, args);

  const columnRects: { id: UniqueIdentifier; left: number; top: number }[] = [];
  for (const container of context.droppableContainers.getEnabled()) {
    if (container.data.current?.type !== "column") continue;
    const rect = context.droppableRects.get(container.id);
    if (!rect) continue;
    columnRects.push({
      id: container.id,
      left: rect.left,
      top: rect.top,
    });
  }
  columnRects.sort((first, second) => first.left - second.left);
  const currentColumnId = context.active?.data.current?.columnId;
  const currentIndex = columnRects.findIndex(
    (item) => item.id === currentColumnId,
  );
  if (currentIndex < 0) return sortableKeyboardCoordinates(event, args);
  const nextIndex =
    code === KeyboardCode.Right ? currentIndex + 1 : currentIndex - 1;
  const targetColumn = columnRects[nextIndex];
  if (!targetColumn) return undefined;

  const targetRect = context.droppableRects.get(targetColumn.id);
  if (!targetRect) return undefined;
  const minY = targetRect.top + Math.min(60, targetRect.height / 2);
  const maxY = Math.max(minY, targetRect.bottom - 24);
  return {
    x: targetRect.left + Math.min(24, targetRect.width / 2),
    y: Math.max(minY, Math.min(activeRect.top, maxY)),
  };
};

export function KanbanBoard({
  allCards,
  columns,
  hasActiveFilters,
  isAddColumnOpen,
  isStale,
  isSubmitting,
  locale,
  now,
  onCreateCard,
  onCreateColumn,
  onDeleteColumn,
  onMoveCard,
  onOpenCard,
  onRenameColumn,
  onReorderColumns,
  onSetAddColumnOpen,
  t,
  tags,
  visibleCards,
}: {
  allCards: KanbanCardResponseDTO[];
  columns: KanbanColumnResponseDTO[];
  hasActiveFilters: boolean;
  isAddColumnOpen: boolean;
  isStale: boolean;
  isSubmitting: boolean;
  locale: Locale;
  now: Date;
  onCreateCard: (
    columnId: string,
    title: string,
    placement: KanbanCardPlacementDTO,
  ) => Promise<boolean>;
  onCreateColumn: (name: string) => Promise<boolean>;
  onDeleteColumn: (columnId: string) => Promise<boolean>;
  onMoveCard: (
    cardId: string,
    columnId: string,
    position: number,
  ) => Promise<boolean>;
  onOpenCard: (cardId: string) => void;
  onRenameColumn: (columnId: string, name: string) => Promise<boolean>;
  onReorderColumns: (columnIds: string[]) => Promise<boolean>;
  onSetAddColumnOpen: (open: boolean) => void;
  t: Dictionary["kanbanPage"];
  tags: KanbanTagResponseDTO[];
  visibleCards: KanbanCardResponseDTO[];
}) {
  "use no memo";
  const [activeItem, setActiveItem] = useState<ActiveDragItem | undefined>();
  const [dragCards, setDragCards] = useState<
    KanbanCardResponseDTO[] | undefined
  >();
  const [overColumnId, setOverColumnId] = useState<string | undefined>();
  const [newColumnName, setNewColumnName] = useState("");
  const lastOverIdRef = useRef<UniqueIdentifier | undefined>(undefined);
  const recentlyMovedToNewContainerRef = useRef(false);
  const dragOriginRef = useRef<
    | {
        columnId: string;
        hasActiveFilters: boolean;
        position: number;
        visibleIndex: number;
      }
    | undefined
  >(undefined);
  const addColumnInputRef = useRef<HTMLInputElement>(null);
  const prefersReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );

  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: kanbanKeyboardCoordinateGetter,
    }),
  );

  const displayedCards = dragCards ?? visibleCards;
  const columnIds = columns.map((column) => column.id);
  const columnIdSet = new Set(columnIds);
  const columnsById = new Map(columns.map((column) => [column.id, column]));
  const tagsById = new Map(tags.map((tag) => [tag.id, tag]));
  const activeCard =
    activeItem?.type === "card"
      ? displayedCards.find((card) => card.id === activeItem.id)
      : undefined;
  const activeColumn =
    activeItem?.type === "column"
      ? columns.find((column) => column.id === activeItem.id)
      : undefined;
  const totalCountsByColumn = new Map<string, number>();
  for (const card of allCards) {
    totalCountsByColumn.set(
      card.columnId,
      (totalCountsByColumn.get(card.columnId) ?? 0) + 1,
    );
  }
  if (
    activeCard &&
    dragOriginRef.current &&
    activeCard.columnId !== dragOriginRef.current.columnId
  ) {
    const originColumnId = dragOriginRef.current.columnId;
    totalCountsByColumn.set(
      originColumnId,
      Math.max(0, (totalCountsByColumn.get(originColumnId) ?? 1) - 1),
    );
    totalCountsByColumn.set(
      activeCard.columnId,
      (totalCountsByColumn.get(activeCard.columnId) ?? 0) + 1,
    );
  }

  const collisionDetection: CollisionDetection = (args) => {
    if (activeItem?.type === "column") {
      return closestCenter({
        ...args,
        droppableContainers: args.droppableContainers.filter((container) =>
          columnIdSet.has(String(container.id)),
        ),
      });
    }
    if (
      recentlyMovedToNewContainerRef.current &&
      lastOverIdRef.current !== undefined
    ) {
      return [{ id: lastOverIdRef.current }];
    }
    const pointerIntersections = pointerWithin(args);
    const intersections =
      pointerIntersections.length > 0
        ? pointerIntersections
        : rectIntersection(args);
    let overId = getFirstCollision(intersections, "id") ?? undefined;
    if (overId !== undefined) {
      const overIdString = String(overId);
      if (columnIdSet.has(overIdString)) {
        const cardsInColumn = getColumnCards(displayedCards, overIdString);
        if (cardsInColumn.length > 0) {
          const cardIdSet = new Set(cardsInColumn.map((card) => card.id));
          const closestCard = closestCenter({
            ...args,
            droppableContainers: args.droppableContainers.filter((container) =>
              cardIdSet.has(String(container.id)),
            ),
          })[0];
          if (closestCard) {
            overId = closestCard.id;
          }
        }
      }
      lastOverIdRef.current = overId;
      return [{ id: overId }];
    }
    if (lastOverIdRef.current !== undefined) {
      return [{ id: lastOverIdRef.current }];
    }
    return [];
  };

  function findColumnOfItem(
    cards: KanbanCardResponseDTO[],
    id: string,
  ): string | undefined {
    if (columnIdSet.has(id)) return id;
    return cards.find((card) => card.id === id)?.columnId;
  }

  const announcements: Announcements = {
    onDragStart({ active }) {
      const id = String(active.id);
      if (columnIdSet.has(id)) {
        const column = columnsById.get(id);
        return t.dnd.pickedUpColumn.replace("{name}", column?.name ?? "");
      }
      const card = displayedCards.find((item) => item.id === id);
      return t.dnd.pickedUpCard.replace("{title}", card?.title ?? "");
    },
    onDragOver({ active, over }) {
      if (!over) return undefined;
      const activeId = String(active.id);
      const overId = String(over.id);
      if (columnIdSet.has(activeId)) {
        const column = columnsById.get(activeId);
        const target = columnsById.get(overId);
        return t.dnd.movedColumn
          .replace("{name}", column?.name ?? "")
          .replace("{target}", target?.name ?? "");
      }
      const card = displayedCards.find((item) => item.id === activeId);
      const columnId = findColumnOfItem(displayedCards, overId);
      const column = columnId ? columnsById.get(columnId) : undefined;
      return t.dnd.movedCardToColumn
        .replace("{title}", card?.title ?? "")
        .replace("{column}", column?.name ?? "");
    },
    onDragEnd({ active, over }) {
      if (!over) return t.dnd.cancelledDrag;
      const activeId = String(active.id);
      const overId = String(over.id);
      if (columnIdSet.has(activeId)) {
        const column = columnsById.get(activeId);
        return t.dnd.droppedColumn.replace("{name}", column?.name ?? "");
      }
      const card = displayedCards.find((item) => item.id === activeId);
      const columnId = findColumnOfItem(displayedCards, overId);
      const column = columnId ? columnsById.get(columnId) : undefined;
      return t.dnd.droppedCard
        .replace("{title}", card?.title ?? "")
        .replace("{column}", column?.name ?? "");
    },
    onDragCancel() {
      return t.dnd.cancelledDrag;
    },
  };

  function onDragStart(event: DragStartEvent) {
    const type = event.active.data.current?.type;
    const id = String(event.active.id);
    if (type === "column") {
      setActiveItem({ type: "column", id });
      setDragCards(undefined);
      setOverColumnId(undefined);
      return;
    }
    const origin = visibleCards.find((card) => card.id === id);
    if (origin) {
      const originVisibleIndex = getColumnCards(
        visibleCards,
        origin.columnId,
      ).findIndex((card) => card.id === id);
      dragOriginRef.current = {
        columnId: origin.columnId,
        hasActiveFilters,
        position: origin.position,
        visibleIndex: originVisibleIndex,
      };
    }
    setActiveItem({ type: "card", id });
    setDragCards(visibleCards);
    setOverColumnId(origin?.columnId);
  }

  function onDragOver(event: DragOverEvent) {
    if (activeItem?.type !== "card") return;
    const { active, over } = event;
    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);
    if (activeId === overId) return;

    const sourceCards = dragCards ?? visibleCards;
    const activeColumnId = findColumnOfItem(sourceCards, activeId);
    const targetColumnId = findColumnOfItem(sourceCards, overId);
    if (!activeColumnId || !targetColumnId) return;
    if (overColumnId !== targetColumnId) {
      setOverColumnId(targetColumnId);
    }

    const targetColumnCards = getColumnCards(sourceCards, targetColumnId);
    let nextIndex = targetColumnCards.length;
    if (!columnIdSet.has(overId)) {
      const overIndex = targetColumnCards.findIndex(
        (card) => card.id === overId,
      );
      if (overIndex >= 0) {
        const activeRect = active.rect.current.translated;
        const isBelowOver =
          activeRect !== null &&
          activeRect.top > over.rect.top + over.rect.height / 2;
        if (activeColumnId === targetColumnId) {
          nextIndex = overIndex;
        } else {
          nextIndex = isBelowOver ? overIndex + 1 : overIndex;
        }
      }
    }
    const currentCard = sourceCards.find((card) => card.id === activeId);
    if (
      currentCard &&
      currentCard.columnId === targetColumnId &&
      currentCard.position === nextIndex
    ) {
      return;
    }
    if (activeColumnId !== targetColumnId) {
      recentlyMovedToNewContainerRef.current = true;
    }
    setDragCards(
      applyKanbanCardMove(sourceCards, activeId, targetColumnId, nextIndex),
    );
  }

  function resetDragState() {
    setActiveItem(undefined);
    setDragCards(undefined);
    setOverColumnId(undefined);
    lastOverIdRef.current = undefined;
    recentlyMovedToNewContainerRef.current = false;
    dragOriginRef.current = undefined;
  }

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    const currentActive = activeItem;
    const finalCards = dragCards;
    const origin = dragOriginRef.current;
    resetDragState();

    if (!currentActive || !over) return;
    const activeId = String(active.id);
    const overId = String(over.id);

    if (currentActive.type === "column") {
      if (activeId === overId) return;
      const oldIndex = columnIds.indexOf(activeId);
      const newIndex = columnIds.indexOf(overId);
      if (oldIndex < 0 || newIndex < 0) return;
      const nextOrder = arrayMove(columnIds, oldIndex, newIndex);
      void onReorderColumns(nextOrder);
      return;
    }

    if (!origin) return;
    const target = resolveKanbanDropTarget({
      activeCardId: activeId,
      allCards,
      hasActiveFilters: origin.hasActiveFilters,
      originColumnId: origin.columnId,
      originPosition: origin.position,
      originVisibleIndex: origin.visibleIndex,
      workingCards: finalCards ?? visibleCards,
    });
    if (!target) return;
    void onMoveCard(activeId, target.columnId, target.position);
  }

  function onMoveColumnByOffset(index: number, delta: number) {
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= columnIds.length) return;
    const nextOrder = arrayMove(columnIds, index, nextIndex);
    void onReorderColumns(nextOrder);
  }

  async function onSubmitNewColumn() {
    const trimmed = newColumnName.trim();
    if (!trimmed || isSubmitting) return;
    const isCreated = await onCreateColumn(trimmed);
    if (!isCreated) return;
    setNewColumnName("");
    onSetAddColumnOpen(false);
  }

  function onAddColumnKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      void onSubmitNewColumn();
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setNewColumnName("");
      onSetAddColumnOpen(false);
    }
  }

  useEffect(() => {
    if (!recentlyMovedToNewContainerRef.current) return;
    const frameId = requestAnimationFrame(() => {
      recentlyMovedToNewContainerRef.current = false;
    });
    return () => cancelAnimationFrame(frameId);
  }, [dragCards]);

  useEffect(() => {
    if (isAddColumnOpen) {
      addColumnInputRef.current?.focus();
    }
  }, [isAddColumnOpen]);

  return (
    <DndContext
      accessibility={{ announcements }}
      collisionDetection={collisionDetection}
      onDragCancel={resetDragState}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      onDragStart={onDragStart}
      sensors={sensors}
    >
      <div
        className={cn(
          "flex min-h-0 flex-1 items-start gap-3 overflow-x-auto overflow-y-hidden px-4 pb-6 sm:px-6",
          !activeItem &&
            "max-md:scroll-px-4 max-md:snap-x max-md:snap-mandatory",
        )}
      >
        <SortableContext
          items={columnIds}
          strategy={horizontalListSortingStrategy}
        >
          {columns.map((column, index) => (
            <KanbanColumnView
              canMoveLeft={index > 0}
              canMoveRight={index < columns.length - 1}
              cards={getColumnCards(displayedCards, column.id)}
              column={column}
              hasActiveFilters={hasActiveFilters}
              isDropTarget={
                activeItem?.type === "card" && overColumnId === column.id
              }
              isStale={isStale}
              isSubmitting={isSubmitting}
              key={column.id}
              locale={locale}
              now={now}
              onCreateCard={onCreateCard}
              onDeleteColumn={onDeleteColumn}
              onMoveColumnLeft={() => onMoveColumnByOffset(index, -1)}
              onMoveColumnRight={() => onMoveColumnByOffset(index, 1)}
              onOpenCard={onOpenCard}
              onRenameColumn={onRenameColumn}
              prefersReducedMotion={prefersReducedMotion}
              t={t}
              tagsById={tagsById}
              totalCardCount={totalCountsByColumn.get(column.id) ?? 0}
            />
          ))}
        </SortableContext>
        <div className="w-72 shrink-0 snap-start">
          {isAddColumnOpen ? (
            <div className="space-y-2 rounded-xl border border-brand/45 bg-card p-3">
              <Input
                aria-label={t.addColumnPlaceholder}
                maxLength={80}
                onChange={(event) => setNewColumnName(event.target.value)}
                onKeyDown={onAddColumnKeyDown}
                placeholder={t.addColumnPlaceholder}
                ref={addColumnInputRef}
                value={newColumnName}
              />
              <div className="flex items-center gap-1.5">
                <Button
                  disabled={isSubmitting || !newColumnName.trim()}
                  onClick={() => void onSubmitNewColumn()}
                  size="sm"
                  type="button"
                >
                  {t.addColumnConfirm}
                </Button>
                <Button
                  aria-label={t.cancelAction}
                  onClick={() => {
                    setNewColumnName("");
                    onSetAddColumnOpen(false);
                  }}
                  size="icon-sm"
                  type="button"
                  variant="ghost"
                >
                  <X />
                </Button>
              </div>
            </div>
          ) : (
            <Button
              className="h-11 w-full justify-start rounded-xl border border-border border-dashed bg-card px-3.5 text-muted-foreground hover:border-brand/40 hover:bg-muted hover:text-foreground"
              onClick={() => onSetAddColumnOpen(true)}
              type="button"
              variant="ghost"
            >
              <Plus />
              {t.addColumnAction}
            </Button>
          )}
        </div>
      </div>
      <DragOverlay dropAnimation={prefersReducedMotion ? null : DROP_ANIMATION}>
        {activeCard && (
          <KanbanCardSurface
            card={activeCard}
            isOverlay
            locale={locale}
            now={now}
            t={t}
            tagsById={tagsById}
          />
        )}
        {activeColumn && (
          <KanbanColumnOverlay
            cards={getColumnCards(displayedCards, activeColumn.id)}
            column={activeColumn}
            locale={locale}
            now={now}
            t={t}
            tagsById={tagsById}
          />
        )}
      </DragOverlay>
    </DndContext>
  );
}
