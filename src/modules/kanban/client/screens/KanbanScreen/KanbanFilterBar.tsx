import { AlertCircle, Clock, Search, X } from "lucide-react";
import { Button } from "~/client/shared/components/ui/button";
import { Input } from "~/client/shared/components/ui/input";
import { cn } from "~/client/shared/components/ui/lib/utils";
import type { Dictionary } from "~/client/shared/i18n/dictionary";
import { KanbanTagChip } from "~/modules/kanban/client/components/KanbanTagChip";
import { KanbanDueFilter } from "~/modules/kanban/client/parsers/KanbanSearch";
import type { KanbanTagResponseDTO } from "~/modules/kanban/contracts/http/kanban";

export function KanbanFilterBar({
  dueFilter,
  hasActiveFilters,
  onClear,
  onQueryChange,
  onToggleTag,
  onToggleUrgent,
  overdueCount,
  query,
  selectedTagIds,
  soonCount,
  t,
  tags,
  totalCardCount,
  visibleCardCount,
}: {
  dueFilter: KanbanDueFilter;
  hasActiveFilters: boolean;
  onClear: () => void;
  onQueryChange: (query: string) => void;
  onToggleTag: (tagId: string) => void;
  onToggleUrgent: () => void;
  overdueCount: number;
  query: string;
  selectedTagIds: string[];
  soonCount: number;
  t: Dictionary["kanbanPage"];
  tags: KanbanTagResponseDTO[];
  totalCardCount: number;
  visibleCardCount: number;
}) {
  const isUrgentActive = dueFilter === KanbanDueFilter.Urgent;
  const hasUrgentCards = overdueCount > 0 || soonCount > 0;
  const hasUrgentButton = hasUrgentCards || isUrgentActive;
  const urgentParts: string[] = [];
  if (overdueCount === 1) {
    urgentParts.push(t.urgentFilterOverdueOne);
  } else if (overdueCount > 1) {
    urgentParts.push(
      t.urgentFilterOverdue.replace("{count}", String(overdueCount)),
    );
  }
  if (soonCount === 1) {
    urgentParts.push(t.urgentFilterSoonOne);
  } else if (soonCount > 1) {
    urgentParts.push(t.urgentFilterSoon.replace("{count}", String(soonCount)));
  }
  const urgentLabel =
    urgentParts.length > 0 ? urgentParts.join(" · ") : t.urgentFilterActive;
  const hasChipRow = tags.length > 0 || hasUrgentButton;

  const urgentButton = hasUrgentButton && (
    <button
      aria-pressed={isUrgentActive}
      className={cn(
        "inline-flex h-11 pointer-fine:h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 font-medium text-xs outline-none transition-all focus-visible:ring-3 focus-visible:ring-ring/50",
        overdueCount > 0
          ? "border-destructive-line bg-destructive-soft text-destructive"
          : "border-warning-line bg-warning-soft text-warning",
        isUrgentActive &&
          "ring-2 ring-brand/60 ring-offset-1 ring-offset-background",
      )}
      onClick={onToggleUrgent}
      type="button"
    >
      {overdueCount > 0 ? (
        <AlertCircle aria-hidden="true" className="size-3.5 shrink-0" />
      ) : (
        <Clock aria-hidden="true" className="size-3.5 shrink-0" />
      )}
      <span>{urgentLabel}</span>
    </button>
  );

  return (
    <div className="space-y-2 px-4 pb-3 sm:px-6">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            aria-label={t.searchPlaceholder}
            className="pr-9 pl-8"
            id="kanban-filter-search"
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder={t.searchPlaceholder}
            type="search"
            value={query}
          />
          {query && (
            <Button
              aria-label={t.clearSearch}
              className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground"
              onClick={() => onQueryChange("")}
              size="icon-xs"
              type="button"
              variant="ghost"
            >
              <X />
            </Button>
          )}
        </div>
        <div className="hidden items-center gap-2 sm:flex">
          {urgentButton}
          {hasActiveFilters && (
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground text-xs tabular-nums">
                {t.showingCards
                  .replace("{visible}", String(visibleCardCount))
                  .replace("{total}", String(totalCardCount))}
              </span>
              <Button
                onClick={onClear}
                size="sm"
                type="button"
                variant="outline"
              >
                <X />
                {t.clearFilters}
              </Button>
            </div>
          )}
        </div>
        {hasActiveFilters && (
          <Button
            className="shrink-0 sm:hidden"
            onClick={onClear}
            size="sm"
            type="button"
            variant="outline"
          >
            <X />
            {t.clearFilters}
          </Button>
        )}
      </div>
      {hasChipRow && (
        <div className="flex items-center gap-2">
          <fieldset
            aria-label={t.filterTagsLabel}
            className="m-0 flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto border-0 p-0 pb-0.5"
          >
            {hasUrgentButton && (
              <span className="shrink-0 sm:hidden">{urgentButton}</span>
            )}
            {tags.map((tag) => (
              <KanbanTagChip
                color={tag.color}
                isSelected={selectedTagIds.includes(tag.id)}
                key={tag.id}
                name={tag.name}
                onClick={() => onToggleTag(tag.id)}
              />
            ))}
          </fieldset>
          {selectedTagIds.length > 1 && (
            <span className="hidden shrink-0 text-muted-foreground text-xs md:inline">
              {t.matchingAllTags}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
