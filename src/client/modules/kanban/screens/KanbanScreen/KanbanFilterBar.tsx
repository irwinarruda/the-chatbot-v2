import { AlertCircle, Clock, Search, X } from "lucide-react";
import { KanbanTagChip } from "~/client/modules/kanban/components/KanbanTagChip";
import { KanbanDueFilter } from "~/client/modules/kanban/parsers/KanbanSearch";
import { Button } from "~/client/shared/components/ui/button";
import { Input } from "~/client/shared/components/ui/input";
import { cn } from "~/client/shared/components/ui/lib/utils";
import type { Dictionary } from "~/client/shared/i18n/dictionary";
import type { KanbanTagResponseDTO } from "~/contracts/http/kanban/kanban";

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
  const urgentParts: string[] = [];
  if (overdueCount > 0) {
    urgentParts.push(
      t.urgentFilterOverdue.replace("{count}", String(overdueCount)),
    );
  }
  if (soonCount > 0) {
    urgentParts.push(t.urgentFilterSoon.replace("{count}", String(soonCount)));
  }
  const urgentLabel =
    urgentParts.length > 0 ? urgentParts.join(" · ") : t.urgentFilterActive;

  return (
    <div className="space-y-2.5 px-4 pb-3 sm:px-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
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
              aria-label={t.clearFilters}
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
        <div className="flex flex-wrap items-center gap-2">
          {(hasUrgentCards || isUrgentActive) && (
            <button
              aria-pressed={isUrgentActive}
              className={cn(
                "inline-flex h-11 pointer-fine:h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 font-medium text-xs outline-none transition-all focus-visible:ring-3 focus-visible:ring-ring/50",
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
          )}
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
      </div>
      {tags.length > 0 && (
        <fieldset
          aria-label={t.filterTagsLabel}
          className="m-0 flex items-center gap-1.5 overflow-x-auto border-0 p-0 pb-0.5"
        >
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
      )}
    </div>
  );
}
