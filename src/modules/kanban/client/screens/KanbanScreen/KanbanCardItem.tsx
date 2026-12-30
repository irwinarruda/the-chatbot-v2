import { defaultAnimateLayoutChanges, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { AlignLeft, GripVertical } from "lucide-react";
import type {
  ButtonHTMLAttributes,
  KeyboardEvent,
  MouseEvent,
  MouseEventHandler,
  TouchEvent,
  TouchEventHandler,
} from "react";
import { cn } from "~/client/shared/components/ui/lib/utils";
import type { Dictionary } from "~/client/shared/i18n/dictionary";
import {
  getKanbanCardDueAccentClass,
  KanbanDueBadge,
} from "~/modules/kanban/client/components/KanbanDueBadge";
import { KanbanTagChip } from "~/modules/kanban/client/components/KanbanTagChip";
import type {
  KanbanCardResponseDTO,
  KanbanTagResponseDTO,
} from "~/modules/kanban/contracts/http/kanban";
import type { Locale } from "~/shared/domain/prefs";

const CARD_TRANSITION = {
  duration: 240,
  easing: "cubic-bezier(0.22, 1, 0.36, 1)",
};

export function KanbanCardSurface({
  card,
  dragHandleProps,
  isOverlay = false,
  locale,
  now,
  onDragMouseDown,
  onDragTouchStart,
  onOpen,
  t,
  tagsById,
}: {
  card: KanbanCardResponseDTO;
  dragHandleProps?: ButtonHTMLAttributes<HTMLButtonElement>;
  isOverlay?: boolean;
  locale: Locale;
  now: Date;
  onDragMouseDown?: MouseEventHandler<HTMLButtonElement>;
  onDragTouchStart?: TouchEventHandler<HTMLButtonElement>;
  onOpen?: () => void;
  t: Dictionary["kanbanPage"];
  tagsById: Map<string, KanbanTagResponseDTO>;
}) {
  const cardTags = card.tagIds
    .map((id) => tagsById.get(id))
    .filter((tag): tag is KanbanTagResponseDTO => Boolean(tag));
  const hasDescription = card.description.trim().length > 0;
  const hasMeta = Boolean(card.dueDate) || hasDescription;
  const dueAccent = getKanbanCardDueAccentClass(card.dueDate, now);

  return (
    <div
      className={cn(
        "group relative select-none rounded-lg border border-border bg-background p-3 shadow-scrim/20 shadow-xs transition-[border-color,box-shadow,background-color] duration-150 motion-reduce:transition-none",
        dueAccent,
        isOverlay
          ? "cursor-grabbing border-brand/50 shadow-2xl shadow-scrim/35 ring-2 ring-brand/40 motion-safe:rotate-2 motion-safe:scale-103"
          : "cursor-grab hover:border-brand/50 hover:shadow-scrim/15 hover:shadow-sm active:cursor-grabbing",
      )}
    >
      {cardTags.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1 pr-6">
          {cardTags.map((tag) => (
            <KanbanTagChip
              color={tag.color}
              key={tag.id}
              name={tag.name}
              isCompact
            />
          ))}
        </div>
      )}
      <div className="flex items-start justify-between gap-2">
        {onOpen ? (
          <button
            className="min-w-0 flex-1 cursor-pointer text-left font-medium text-foreground text-sm leading-snug outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
            onClick={onOpen}
            onMouseDown={onDragMouseDown}
            onTouchStart={onDragTouchStart}
            type="button"
          >
            {card.title}
          </button>
        ) : (
          <p className="m-0 min-w-0 flex-1 font-medium text-foreground text-sm leading-snug">
            {card.title}
          </p>
        )}
        {dragHandleProps && (
          <button
            aria-label={t.dragCardLabel.replace("{title}", card.title)}
            className="relative z-10 -mt-1 -mr-1 inline-flex size-6 shrink-0 cursor-grab items-center justify-center rounded-md text-muted-foreground opacity-60 outline-none transition-opacity hover:bg-muted hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100"
            onMouseDown={onDragMouseDown}
            onTouchStart={onDragTouchStart}
            type="button"
            {...dragHandleProps}
          >
            <GripVertical aria-hidden="true" className="size-3.5" />
          </button>
        )}
      </div>
      {hasMeta && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {card.dueDate && (
            <KanbanDueBadge
              dueDate={card.dueDate}
              locale={locale}
              now={now}
              t={t}
            />
          )}
          {hasDescription && (
            <span
              className="inline-flex items-center text-muted-foreground"
              title={t.cardHasDescription}
            >
              <AlignLeft aria-hidden="true" className="size-3.5" />
              <span className="sr-only">{t.cardHasDescription}</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export function KanbanCardItem({
  card,
  locale,
  now,
  onOpen,
  prefersReducedMotion,
  t,
  tagsById,
}: {
  card: KanbanCardResponseDTO;
  locale: Locale;
  now: Date;
  onOpen: () => void;
  prefersReducedMotion: boolean;
  t: Dictionary["kanbanPage"];
  tagsById: Map<string, KanbanTagResponseDTO>;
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
    id: card.id,
    data: {
      type: "card",
      card,
      columnId: card.columnId,
    },
    transition: prefersReducedMotion ? null : CARD_TRANSITION,
    animateLayoutChanges: prefersReducedMotion
      ? () => false
      : (args) => defaultAnimateLayoutChanges({ ...args, wasDragging: true }),
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition: prefersReducedMotion ? undefined : transition,
  };

  function onHandleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (listeners?.onKeyDown) listeners.onKeyDown(event);
  }

  function onDragMouseDown(event: MouseEvent<HTMLElement>) {
    if (listeners?.onMouseDown) listeners.onMouseDown(event);
  }

  function onDragTouchStart(event: TouchEvent<HTMLElement>) {
    if (listeners?.onTouchStart) listeners.onTouchStart(event);
  }

  if (isDragging) {
    return (
      <div
        aria-hidden="true"
        className="rounded-lg border border-brand/45 border-dashed bg-brand-soft/35"
        ref={setNodeRef}
        style={style}
      >
        <div className="pointer-events-none invisible">
          <KanbanCardSurface
            card={card}
            locale={locale}
            now={now}
            t={t}
            tagsById={tagsById}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="touch-manipulation" ref={setNodeRef} style={style}>
      <KanbanCardSurface
        card={card}
        dragHandleProps={{
          ...attributes,
          onKeyDown: onHandleKeyDown,
        }}
        locale={locale}
        now={now}
        onDragMouseDown={onDragMouseDown}
        onDragTouchStart={onDragTouchStart}
        onOpen={onOpen}
        t={t}
        tagsById={tagsById}
      />
    </div>
  );
}
