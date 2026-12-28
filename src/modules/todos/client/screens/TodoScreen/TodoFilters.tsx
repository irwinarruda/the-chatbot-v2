import { CheckCircle2, Circle, Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "~/client/shared/components/ui/button";
import { Input } from "~/client/shared/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/client/shared/components/ui/select";
import { useDebouncedValue } from "~/client/shared/hooks/useDebouncedValue";
import type { Dictionary } from "~/client/shared/i18n/dictionary";
import {
  areTodoFiltersEqual,
  DEFAULT_TODO_FILTERS,
  type TodoFilterValues,
} from "~/modules/todos/client/parsers/TodoSearch";
import type { TodoDueFilterDTO } from "~/modules/todos/contracts/http/todo";
import { TodoDueFilter } from "~/modules/todos/domain/todo-due-filter";
import { TodoStatus } from "~/modules/todos/domain/todo-status";

function getStatusLabel(
  status: TodoFilterValues["status"],
  t: Dictionary["todoPage"],
) {
  if (status === TodoStatus.Pending) return t.statusPending;
  if (status === TodoStatus.Completed) return t.statusCompleted;
  return t.statusAllShort;
}

function getDueLabel(due: TodoFilterValues["due"], t: Dictionary["todoPage"]) {
  if (due === TodoDueFilter.WithDueDate) return t.dueWithDueDate;
  if (due === TodoDueFilter.WithoutDueDate) return t.dueWithoutDueDate;
  return t.dueAll;
}

export function TodoFilters({
  filters,
  onClear,
  onChange,
  t,
}: {
  filters: TodoFilterValues;
  onClear: () => void;
  onChange: (filters: Partial<TodoFilterValues>) => void;
  t: Dictionary["todoPage"];
}) {
  const [draftFilters, setDraftFilters] = useState<TodoFilterValues>(filters);
  const debouncedFilters = useDebouncedValue(draftFilters, 350);
  const hasActiveFilters = !areTodoFiltersEqual(
    draftFilters,
    DEFAULT_TODO_FILTERS,
  );

  function onChangeDraftFilters(patch: Partial<TodoFilterValues>) {
    setDraftFilters((current) => ({ ...current, ...patch }));
  }

  function onClearFilters() {
    setDraftFilters(DEFAULT_TODO_FILTERS);
    onClear();
  }

  useEffect(() => {
    setDraftFilters((current) =>
      areTodoFiltersEqual(current, filters) ? current : filters,
    );
  }, [filters.q, filters.dueDate, filters.due, filters.status]);
  useEffect(() => {
    if (areTodoFiltersEqual(debouncedFilters, filters)) return;
    onChange(debouncedFilters);
  }, [
    debouncedFilters.q,
    debouncedFilters.dueDate,
    debouncedFilters.due,
    debouncedFilters.status,
  ]);

  return (
    <div className="flex flex-col gap-2 md:flex-row md:items-center">
      <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          aria-label={t.searchPlaceholder}
          id="todo-filter-search"
          className="pr-9 pl-8"
          onChange={(event) => onChangeDraftFilters({ q: event.target.value })}
          placeholder={t.searchPlaceholder}
          type="search"
          value={draftFilters.q}
        />
        {hasActiveFilters && (
          <Button
            aria-label={t.clearFilters}
            className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground"
            onClick={onClearFilters}
            size="icon-xs"
            title={t.clearFilters}
            type="button"
            variant="ghost"
          >
            <X />
          </Button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
        <Select
          onValueChange={(value) => {
            if (!value) return;
            onChangeDraftFilters({
              status: value as TodoFilterValues["status"],
            });
          }}
          value={draftFilters.status}
        >
          <SelectTrigger
            aria-label={t.statusFilterLabel}
            id="todo-filter-status"
            className="w-full sm:w-36"
          >
            <SelectValue>{getStatusLabel(draftFilters.status, t)}</SelectValue>
          </SelectTrigger>
          <SelectContent align="start">
            <SelectItem value="all">{t.statusAllShort}</SelectItem>
            <SelectItem value={TodoStatus.Pending}>
              <Circle className="text-warning" />
              {t.statusPending}
            </SelectItem>
            <SelectItem value={TodoStatus.Completed}>
              <CheckCircle2 className="text-success" />
              {t.statusCompleted}
            </SelectItem>
          </SelectContent>
        </Select>
        <Select
          onValueChange={(value) => {
            if (!value) return;
            onChangeDraftFilters({
              due: value as TodoDueFilterDTO,
              dueDate:
                value === TodoDueFilter.WithDueDate ? draftFilters.dueDate : "",
            });
          }}
          value={draftFilters.due}
        >
          <SelectTrigger
            aria-label={t.dueFilterLabel}
            id="todo-filter-due"
            className="w-full sm:w-40"
          >
            <SelectValue>{getDueLabel(draftFilters.due, t)}</SelectValue>
          </SelectTrigger>
          <SelectContent align="start">
            <SelectItem value="all">{t.dueAll}</SelectItem>
            <SelectItem value={TodoDueFilter.WithDueDate}>
              {t.dueWithDueDate}
            </SelectItem>
            <SelectItem value={TodoDueFilter.WithoutDueDate}>
              {t.dueWithoutDueDate}
            </SelectItem>
          </SelectContent>
        </Select>
        {draftFilters.due === TodoDueFilter.WithDueDate && (
          <Input
            aria-label={t.dueDateFilterLabel}
            className="w-full sm:w-40"
            id="todo-filter-due-date"
            onChange={(event) =>
              onChangeDraftFilters({ dueDate: event.target.value })
            }
            title={t.dueDateFilterLabel}
            type="date"
            value={draftFilters.dueDate}
          />
        )}
      </div>
    </div>
  );
}
