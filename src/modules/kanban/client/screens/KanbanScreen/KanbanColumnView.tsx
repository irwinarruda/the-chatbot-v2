import {
  defaultAnimateLayoutChanges,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowLeft,
  ArrowRight,
  Ellipsis,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  type FocusEvent,
  type KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { ConfirmDialog } from "~/client/shared/components/ConfirmDialog";
import { Button } from "~/client/shared/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/client/shared/components/ui/dropdown-menu";
import { Input } from "~/client/shared/components/ui/input";
import { cn } from "~/client/shared/components/ui/lib/utils";
import { Textarea } from "~/client/shared/components/ui/textarea";
import type { Dictionary } from "~/client/shared/i18n/dictionary";
import type {
  KanbanCardPlacementDTO,
  KanbanCardResponseDTO,
  KanbanColumnResponseDTO,
  KanbanTagResponseDTO,
} from "~/modules/kanban/contracts/http/kanban";
import { MAX_KANBAN_CARD_TITLE_LENGTH } from "~/modules/kanban/domain/kanban-card";
import { MAX_KANBAN_COLUMN_NAME_LENGTH } from "~/modules/kanban/domain/kanban-column";
import type { Locale } from "~/shared/domain/prefs";
import { KanbanCardItem, KanbanCardSurface } from "./KanbanCardItem";

const COLUMN_TRANSITION = {
  duration: 240,
  easing: "cubic-bezier(0.22, 1, 0.36, 1)",
};

export function KanbanColumnOverlay({
  cards,
  column,
  locale,
  now,
  t,
  tagsById,
}: {
  cards: KanbanCardResponseDTO[];
  column: KanbanColumnResponseDTO;
  locale: Locale;
  now: Date;
  t: Dictionary["kanbanPage"];
  tagsById: Map<string, KanbanTagResponseDTO>;
}) {
  return (
    <div className="flex max-h-96 w-72 shrink-0 flex-col overflow-hidden rounded-xl border border-brand/50 bg-card shadow-2xl shadow-scrim/35 ring-2 ring-brand/40 motion-safe:rotate-1 motion-safe:scale-102">
      <div className="flex items-center gap-2 border-border border-b px-3 py-2.5">
        <GripVertical
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground"
        />
        <span className="min-w-0 flex-1 truncate font-semibold text-foreground text-sm">
          {column.name}
        </span>
        <span className="rounded-md bg-muted px-1.5 py-0.5 font-medium text-muted-foreground text-xs tabular-nums">
          {cards.length}
        </span>
      </div>
      <div className="flex flex-col gap-2 overflow-hidden p-2.5">
        {cards.slice(0, 5).map((card) => (
          <KanbanCardSurface
            card={card}
            key={card.id}
            locale={locale}
            now={now}
            t={t}
            tagsById={tagsById}
          />
        ))}
      </div>
    </div>
  );
}

export function KanbanColumnView({
  canMoveLeft,
  canMoveRight,
  cards,
  column,
  hasActiveFilters,
  isDropTarget,
  isStale,
  isSubmitting,
  locale,
  now,
  onCreateCard,
  onDeleteColumn,
  onMoveColumnLeft,
  onMoveColumnRight,
  onOpenCard,
  onRenameColumn,
  prefersReducedMotion,
  t,
  tagsById,
  totalCardCount,
}: {
  canMoveLeft: boolean;
  canMoveRight: boolean;
  cards: KanbanCardResponseDTO[];
  column: KanbanColumnResponseDTO;
  hasActiveFilters: boolean;
  isDropTarget: boolean;
  isStale: boolean;
  isSubmitting: boolean;
  locale: Locale;
  now: Date;
  onCreateCard: (
    columnId: string,
    title: string,
    placement: KanbanCardPlacementDTO,
  ) => Promise<boolean>;
  onDeleteColumn: (columnId: string) => Promise<boolean>;
  onMoveColumnLeft: () => void;
  onMoveColumnRight: () => void;
  onOpenCard: (cardId: string) => void;
  onRenameColumn: (columnId: string, name: string) => Promise<boolean>;
  prefersReducedMotion: boolean;
  t: Dictionary["kanbanPage"];
  tagsById: Map<string, KanbanTagResponseDTO>;
  totalCardCount: number;
}) {
  "use no memo";
  const {
    attributes,
    isDragging,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({
    id: column.id,
    data: {
      type: "column",
      column,
    },
    disabled: { draggable: isStale },
    transition: prefersReducedMotion ? null : COLUMN_TRANSITION,
    animateLayoutChanges: prefersReducedMotion
      ? () => false
      : (args) => defaultAnimateLayoutChanges({ ...args, wasDragging: true }),
  });

  const [isRenaming, setIsRenaming] = useState(false);
  const [columnNameDraft, setColumnNameDraft] = useState(column.name);
  const [composerPlacement, setComposerPlacement] = useState<
    KanbanCardPlacementDTO | undefined
  >();
  const [newCardTitle, setNewCardTitle] = useState("");
  const [isAddingCard, setIsAddingCard] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const composerInputRef = useRef<HTMLTextAreaElement>(null);
  const composerContainerRef = useRef<HTMLDivElement>(null);

  const cardIds = cards.map((card) => card.id);
  const countLabel =
    hasActiveFilters && cards.length !== totalCardCount
      ? `${cards.length}/${totalCardCount}`
      : String(totalCardCount);
  const deleteDescription = getDeleteColumnDescription(totalCardCount, t);
  const style = {
    transform: CSS.Translate.toString(transform),
    transition: prefersReducedMotion ? undefined : transition,
  };

  function onStartRename() {
    setColumnNameDraft(column.name);
    setIsRenaming(true);
  }

  async function onCommitRename() {
    const trimmed = columnNameDraft.trim();
    setIsRenaming(false);
    if (!trimmed || trimmed === column.name) {
      setColumnNameDraft(column.name);
      return;
    }
    const isSaved = await onRenameColumn(column.id, trimmed);
    if (!isSaved) setColumnNameDraft(column.name);
  }

  function onRenameKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      void onCommitRename();
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setColumnNameDraft(column.name);
      setIsRenaming(false);
    }
  }

  function onOpenComposer(placement: KanbanCardPlacementDTO) {
    setComposerPlacement(placement);
    setNewCardTitle("");
  }

  function onCloseComposer() {
    setComposerPlacement(undefined);
    setNewCardTitle("");
  }

  function onComposerBlur(event: FocusEvent<HTMLElement>) {
    if (composerContainerRef.current?.contains(event.relatedTarget)) return;
    if (newCardTitle.trim()) return;
    onCloseComposer();
  }

  async function onSubmitNewCard() {
    const trimmed = newCardTitle.trim();
    if (!trimmed || !composerPlacement || isAddingCard) return;
    setIsAddingCard(true);
    try {
      const isCreated = await onCreateCard(
        column.id,
        trimmed,
        composerPlacement,
      );
      if (!isCreated) return;
      setNewCardTitle("");
      composerInputRef.current?.focus();
    } finally {
      setIsAddingCard(false);
    }
  }

  function onComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void onSubmitNewCard();
    }
    if (event.key === "Escape") {
      event.preventDefault();
      onCloseComposer();
    }
  }

  async function onConfirmDelete() {
    const isDeleted = await onDeleteColumn(column.id);
    if (isDeleted) setIsDeleteConfirmOpen(false);
  }

  useEffect(() => {
    setColumnNameDraft(column.name);
  }, [column.name]);

  useEffect(() => {
    if (isRenaming) {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }
  }, [isRenaming]);

  useEffect(() => {
    if (composerPlacement) {
      composerInputRef.current?.focus();
    }
  }, [composerPlacement]);

  useEffect(() => {
    if (!composerPlacement || isAddingCard) return;
    composerContainerRef.current?.scrollIntoView({ block: "nearest" });
  }, [composerPlacement, isAddingCard, newCardTitle]);

  const composer = composerPlacement && (
    <div className="space-y-2" ref={composerContainerRef}>
      <Textarea
        aria-label={t.addCardTitlePlaceholder}
        className="resize-none border-border bg-background p-3 font-medium leading-snug shadow-scrim/20 shadow-xs"
        maxLength={MAX_KANBAN_CARD_TITLE_LENGTH}
        onBlur={onComposerBlur}
        onChange={(event) => setNewCardTitle(event.target.value)}
        onKeyDown={onComposerKeyDown}
        placeholder={t.addCardTitlePlaceholder}
        ref={composerInputRef}
        rows={2}
        value={newCardTitle}
      />
      <div className="flex items-center gap-1.5">
        <Button
          disabled={isAddingCard || !newCardTitle.trim()}
          onBlur={onComposerBlur}
          onClick={() => void onSubmitNewCard()}
          size="sm"
          type="button"
        >
          {t.addCardConfirm}
        </Button>
        <Button
          aria-label={t.cancelAction}
          onBlur={onComposerBlur}
          onClick={onCloseComposer}
          size="icon-sm"
          type="button"
          variant="ghost"
        >
          <X />
        </Button>
      </div>
    </div>
  );

  return (
    <section
      aria-label={column.name}
      className={cn(
        "flex max-h-full w-72 shrink-0 snap-start flex-col rounded-xl border bg-card transition-[border-color,box-shadow,opacity] duration-150 motion-reduce:transition-none",
        getColumnStateClassName(isDragging, isDropTarget),
      )}
      ref={setNodeRef}
      style={style}
    >
      <div className="flex shrink-0 items-center gap-1.5 border-border border-b px-2.5 py-1.5">
        <button
          aria-label={t.dragColumnLabel.replace("{name}", column.name)}
          className="inline-flex size-11 pointer-fine:size-7 shrink-0 cursor-grab items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing aria-disabled:cursor-not-allowed"
          type="button"
          {...attributes}
          {...listeners}
        >
          <GripVertical aria-hidden="true" className="size-4" />
        </button>
        {isRenaming ? (
          <Input
            aria-label={t.renameColumn}
            className="h-9 pointer-fine:h-8 min-w-0 flex-1 text-sm"
            maxLength={MAX_KANBAN_COLUMN_NAME_LENGTH}
            onBlur={() => void onCommitRename()}
            onChange={(event) => setColumnNameDraft(event.target.value)}
            onKeyDown={onRenameKeyDown}
            ref={renameInputRef}
            value={columnNameDraft}
          />
        ) : (
          <button
            className="flex min-h-11 pointer-fine:min-h-8 min-w-0 flex-1 cursor-pointer items-center truncate rounded-md px-1.5 text-left font-semibold text-foreground text-sm outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            onClick={onStartRename}
            title={t.renameColumn}
            type="button"
          >
            <span className="truncate">{column.name}</span>
          </button>
        )}
        <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 font-medium text-muted-foreground text-xs tabular-nums">
          {countLabel}
        </span>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                aria-label={`${t.columnActions}: ${column.name}`}
                size="icon-sm"
                type="button"
                variant="ghost"
              />
            }
          >
            <Ellipsis />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem onClick={() => onOpenComposer("top")}>
              <Plus />
              {t.addCardTop}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onStartRename}>
              <Pencil />
              {t.renameColumn}
            </DropdownMenuItem>
            {canMoveLeft && (
              <DropdownMenuItem disabled={isStale} onClick={onMoveColumnLeft}>
                <ArrowLeft />
                {t.moveColumnLeft}
              </DropdownMenuItem>
            )}
            {canMoveRight && (
              <DropdownMenuItem disabled={isStale} onClick={onMoveColumnRight}>
                <ArrowRight />
                {t.moveColumnRight}
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => setIsDeleteConfirmOpen(true)}
              variant="destructive"
            >
              <Trash2 />
              {t.deleteColumn}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="flex min-h-16 flex-1 scroll-py-2.5 flex-col gap-2 overflow-y-auto overscroll-contain p-2.5">
        {composerPlacement === "top" && composer}
        <SortableContext items={cardIds} strategy={verticalListSortingStrategy}>
          {cards.map((card) => (
            <KanbanCardItem
              card={card}
              key={card.id}
              locale={locale}
              now={now}
              onOpen={() => onOpenCard(card.id)}
              prefersReducedMotion={prefersReducedMotion}
              t={t}
              tagsById={tagsById}
            />
          ))}
        </SortableContext>
        {cards.length === 0 && !composerPlacement && (
          <p className="m-0 rounded-lg border border-border border-dashed px-3 py-6 text-center text-muted-foreground text-xs">
            {hasActiveFilters ? t.emptyFilterColumnHint : t.emptyColumnHint}
          </p>
        )}
        {composerPlacement === "bottom" && composer}
      </div>
      {composerPlacement !== "bottom" && (
        <div className="shrink-0 border-border/60 border-t p-2">
          <Button
            className="w-full justify-start text-muted-foreground hover:text-foreground"
            onClick={() => onOpenComposer("bottom")}
            size="sm"
            type="button"
            variant="ghost"
          >
            <Plus />
            {t.addCardInline}
          </Button>
        </div>
      )}
      <ConfirmDialog
        cancelLabel={t.cancelAction}
        confirmLabel={t.deleteColumn}
        description={deleteDescription}
        isConfirmDisabled={isStale}
        isDisabled={isSubmitting}
        onConfirm={() => void onConfirmDelete()}
        onOpenChange={setIsDeleteConfirmOpen}
        open={isDeleteConfirmOpen}
        title={t.deleteColumnTitle.replace("{name}", column.name)}
      />
    </section>
  );
}

function getColumnStateClassName(
  isDragging: boolean,
  isDropTarget: boolean,
): string {
  if (isDragging) return "border-brand/45 border-dashed opacity-40";
  if (isDropTarget) return "border-brand/55 ring-1 ring-brand/25";
  return "border-border";
}

function getDeleteColumnDescription(
  count: number,
  t: Dictionary["kanbanPage"],
): string {
  if (count === 0) return t.deleteColumnEmptyConfirmation;
  if (count === 1) return t.deleteColumnWithOneCardConfirmation;
  return t.deleteColumnWithCardsConfirmation.replace("{count}", String(count));
}
