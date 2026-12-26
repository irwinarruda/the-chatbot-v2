import { Outlet, useNavigate } from "@tanstack/react-router";
import { AlertCircle, Columns3, Plus, SearchX, Tag, X } from "lucide-react";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import type { KanbanErrorCode } from "~/client/modules/kanban/app/services/KanbanService";
import {
  KanbanCardDetailDialog,
  type KanbanCardFormValues,
} from "~/client/modules/kanban/components/KanbanCardDetailDialog";
import { KanbanTagManagerDialog } from "~/client/modules/kanban/components/KanbanTagManagerDialog";
import {
  getKanbanDueStatus,
  KanbanDueUrgency,
} from "~/client/modules/kanban/parsers/KanbanDueDate";
import { filterKanbanCards } from "~/client/modules/kanban/parsers/KanbanFilters";
import {
  KanbanDueFilter,
  type KanbanSearch,
  toKanbanRouteSearch,
} from "~/client/modules/kanban/parsers/KanbanSearch";
import { ListEmptyState } from "~/client/shared/components/ListEmptyState";
import { AppShell } from "~/client/shared/components/terminal/AppShell";
import { TerminalPageHeader } from "~/client/shared/components/terminal/TerminalPageHeader";
import {
  Alert,
  AlertAction,
  AlertDescription,
} from "~/client/shared/components/ui/alert";
import { Button } from "~/client/shared/components/ui/button";
import { Skeleton } from "~/client/shared/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "~/client/shared/components/ui/tooltip";
import { clientErrorMessage } from "~/client/shared/error/ApiError";
import { useDebouncedValue } from "~/client/shared/hooks/useDebouncedValue";
import { usePrefs } from "~/client/shared/hooks/usePrefs";
import { getDictionary } from "~/client/shared/i18n/dictionary";
import { useApp } from "~/client/shared/stores/app";
import type { KanbanCardPlacementDTO } from "~/contracts/http/kanban/kanban";
import { KanbanBoard } from "./KanbanBoard";
import { KanbanFilterBar } from "./KanbanFilterBar";

const loadingColumns = ["first", "second", "third"];

export function KanbanScreen({ search }: { search: KanbanSearch }) {
  const navigate = useNavigate();
  const prefs = usePrefs();
  const kanbanBoard = useApp((s) => s.kanbanBoard);
  const kanbanColumns = useApp((s) => s.kanbanColumns);
  const kanbanTags = useApp((s) => s.kanbanTags);
  const kanbanCards = useApp((s) => s.kanbanCards);
  const kanbanError = useApp((s) => s.kanbanError);
  const isKanbanBootstrapping = useApp((s) => s.isKanbanBootstrapping);
  const isKanbanStale = useApp((s) => s.isKanbanStale);
  const isKanbanSubmitting = useApp((s) => s.isKanbanSubmitting);
  const bootstrapKanban = useApp((s) => s.bootstrapKanban);
  const clearKanbanError = useApp((s) => s.clearKanbanError);
  const createKanbanColumn = useApp((s) => s.createKanbanColumn);
  const renameKanbanColumn = useApp((s) => s.renameKanbanColumn);
  const reorderKanbanColumns = useApp((s) => s.reorderKanbanColumns);
  const deleteKanbanColumn = useApp((s) => s.deleteKanbanColumn);
  const createKanbanTag = useApp((s) => s.createKanbanTag);
  const updateKanbanTag = useApp((s) => s.updateKanbanTag);
  const deleteKanbanTag = useApp((s) => s.deleteKanbanTag);
  const createKanbanCard = useApp((s) => s.createKanbanCard);
  const moveKanbanCard = useApp((s) => s.moveKanbanCard);

  const [queryDraft, setQueryDraft] = useState(search.q ?? "");
  const [isCreateCardOpen, setIsCreateCardOpen] = useState(false);
  const [isTagManagerOpen, setIsTagManagerOpen] = useState(false);
  const [isAddColumnOpen, setIsAddColumnOpen] = useState(false);
  const queryDraftRef = useRef(queryDraft);
  const lastWrittenQueryRef = useRef(search.q ?? "");
  const appliedQuery = useDeferredValue(queryDraft);
  const debouncedQuery = useDebouncedValue(queryDraft, 250);

  const dictionary = getDictionary(prefs.locale);
  const t = dictionary.kanbanPage;
  const now = new Date();
  const validTagIds = new Set(kanbanTags.map((tag) => tag.id));
  const selectedTagIds = kanbanBoard
    ? (search.tags ?? []).filter((tagId) => validTagIds.has(tagId))
    : (search.tags ?? []);
  const dueFilter = search.due ?? KanbanDueFilter.All;
  const errorMessages: Record<KanbanErrorCode, string> = {
    loading: t.errorLoading,
    saving: t.errorSaving,
    deleting: t.errorDeleting,
    moving: t.errorMoving,
  };
  const kanbanErrorMessage = clientErrorMessage(kanbanError, errorMessages);
  const visibleCards = filterKanbanCards(
    kanbanCards,
    {
      q: appliedQuery,
      tagIds: selectedTagIds,
      due: dueFilter,
    },
    now,
  );
  const hasActiveFilters =
    appliedQuery.trim() !== "" ||
    selectedTagIds.length > 0 ||
    dueFilter === KanbanDueFilter.Urgent;
  let overdueCount = 0;
  let soonCount = 0;
  for (const card of kanbanCards) {
    if (!card.dueDate) continue;
    const { urgency } = getKanbanDueStatus(card.dueDate, now);
    if (urgency === KanbanDueUrgency.Overdue) {
      overdueCount += 1;
    } else if (
      urgency === KanbanDueUrgency.Today ||
      urgency === KanbanDueUrgency.Tomorrow ||
      urgency === KanbanDueUrgency.Soon
    ) {
      soonCount += 1;
    }
  }
  const hasNoFilterMatches =
    hasActiveFilters && kanbanCards.length > 0 && visibleCards.length === 0;

  function onUpdateSearch(next: KanbanSearch) {
    lastWrittenQueryRef.current = next.q ?? "";
    navigate({
      replace: true,
      search: toKanbanRouteSearch(next),
      to: "/kanban",
    });
  }

  function onToggleTagFilter(tagId: string) {
    const nextTags = selectedTagIds.includes(tagId)
      ? selectedTagIds.filter((id) => id !== tagId)
      : [...selectedTagIds, tagId];
    onUpdateSearch({ q: queryDraft, tags: nextTags, due: dueFilter });
  }

  function onToggleUrgentFilter() {
    const nextDue =
      dueFilter === KanbanDueFilter.Urgent
        ? KanbanDueFilter.All
        : KanbanDueFilter.Urgent;
    onUpdateSearch({ q: queryDraft, tags: selectedTagIds, due: nextDue });
  }

  function onClearFilters() {
    lastWrittenQueryRef.current = "";
    setQueryDraft("");
    navigate({ replace: true, search: {}, to: "/kanban" });
  }

  function onOpenCard(cardId: string) {
    setIsCreateCardOpen(false);
    lastWrittenQueryRef.current = queryDraftRef.current;
    navigate({
      params: { cardId },
      search: toKanbanRouteSearch({
        q: queryDraftRef.current,
        tags: selectedTagIds,
        due: dueFilter,
      }),
      to: "/kanban/$cardId",
    });
  }

  async function onCreateCardInline(
    columnId: string,
    title: string,
    placement: KanbanCardPlacementDTO,
  ) {
    const created = await createKanbanCard({ columnId, title, placement });
    return Boolean(created);
  }

  async function onCreateCardFromDialog(values: KanbanCardFormValues) {
    const created = await createKanbanCard({
      columnId: values.columnId,
      title: values.title,
      description: values.description,
      dueDate: values.dueDate ?? undefined,
      tagIds: values.tagIds,
    });
    if (!created) return;
    setIsCreateCardOpen(false);
  }

  async function onCreateColumn(name: string) {
    const created = await createKanbanColumn(name);
    return Boolean(created);
  }

  async function onRenameColumn(columnId: string, name: string) {
    const updated = await renameKanbanColumn(columnId, name);
    return Boolean(updated);
  }

  useEffect(() => {
    void bootstrapKanban();
  }, []);

  useEffect(() => {
    queryDraftRef.current = queryDraft;
  }, [queryDraft]);

  useEffect(() => {
    const urlQuery = search.q ?? "";
    if (urlQuery === lastWrittenQueryRef.current) return;
    lastWrittenQueryRef.current = urlQuery;
    setQueryDraft(urlQuery);
  }, [search.q]);

  useEffect(() => {
    if (debouncedQuery === lastWrittenQueryRef.current) return;
    onUpdateSearch({
      q: debouncedQuery,
      tags: selectedTagIds,
      due: dueFilter,
    });
  }, [debouncedQuery]);

  return (
    <AppShell
      activePath="/kanban"
      dictionary={dictionary}
      layout="fill"
      showLogout
      title={t.windowTitle}
      width="wide"
    >
      <div className="shrink-0 px-4 pt-3 sm:px-6 sm:pt-5 lg:pt-6 [&_header]:mb-3 sm:[&_header]:mb-5">
        <TerminalPageHeader
          heading={kanbanBoard?.name ?? t.heading}
          primaryAction={{
            icon: Plus,
            isDisabled: kanbanColumns.length === 0,
            label: t.newCardAction,
            onClick: () => setIsCreateCardOpen(true),
          }}
          secondaryActions={[
            {
              icon: Tag,
              label: t.manageTagsAction,
              onClick: () => setIsTagManagerOpen(true),
            },
            {
              icon: Columns3,
              label: t.addColumnAction,
              onClick: () => setIsAddColumnOpen(true),
            },
          ]}
          subtitle={t.subtitle}
        />
        {kanbanErrorMessage && (
          <Alert className="mb-3" variant="destructive">
            <AlertCircle />
            <AlertDescription>{kanbanErrorMessage}</AlertDescription>
            <AlertAction>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      aria-label={dictionary.common.dismiss}
                      onClick={clearKanbanError}
                      size="icon-sm"
                      type="button"
                      variant="ghost"
                    />
                  }
                >
                  <X />
                </TooltipTrigger>
                <TooltipContent>{dictionary.common.dismiss}</TooltipContent>
              </Tooltip>
            </AlertAction>
          </Alert>
        )}
      </div>
      {kanbanBoard && (
        <KanbanFilterBar
          dueFilter={dueFilter}
          hasActiveFilters={hasActiveFilters}
          onClear={onClearFilters}
          onQueryChange={setQueryDraft}
          onToggleTag={onToggleTagFilter}
          onToggleUrgent={onToggleUrgentFilter}
          overdueCount={overdueCount}
          query={queryDraft}
          selectedTagIds={selectedTagIds}
          soonCount={soonCount}
          t={t}
          tags={kanbanTags}
          totalCardCount={kanbanCards.length}
          visibleCardCount={visibleCards.length}
        />
      )}
      {hasNoFilterMatches && (
        <div className="shrink-0 px-4 pb-3 sm:px-6">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2 text-sm">
            <div className="flex min-w-0 items-center gap-2 text-muted-foreground">
              <SearchX aria-hidden="true" className="size-4 shrink-0" />
              <span className="truncate">{t.emptyFilterTitle}</span>
            </div>
            <Button
              onClick={onClearFilters}
              size="xs"
              type="button"
              variant="outline"
            >
              <X />
              {t.clearFilters}
            </Button>
          </div>
        </div>
      )}
      {isKanbanBootstrapping && !kanbanBoard ? (
        <div
          aria-busy="true"
          aria-live="polite"
          className="flex min-h-0 flex-1 gap-3 overflow-hidden px-4 pb-6 sm:px-6"
          role="status"
        >
          <span className="sr-only">{t.loading}</span>
          {loadingColumns.map((column) => (
            <Skeleton
              className="h-full w-72 shrink-0 rounded-xl border border-border bg-card"
              key={column}
            />
          ))}
        </div>
      ) : kanbanColumns.length === 0 && !isAddColumnOpen ? (
        <div className="flex flex-1 items-center justify-center px-4 pb-8">
          <ListEmptyState
            actions={
              <Button onClick={() => setIsAddColumnOpen(true)} type="button">
                <Plus />
                {t.emptyBoardAction}
              </Button>
            }
            description={t.emptyBoardDescription}
            icon={Columns3}
            title={t.emptyBoardTitle}
          />
        </div>
      ) : (
        <KanbanBoard
          allCards={kanbanCards}
          columns={kanbanColumns}
          hasActiveFilters={hasActiveFilters}
          isAddColumnOpen={isAddColumnOpen}
          isStale={isKanbanStale}
          isSubmitting={isKanbanSubmitting}
          locale={prefs.locale}
          now={now}
          onCreateCard={onCreateCardInline}
          onCreateColumn={onCreateColumn}
          onDeleteColumn={deleteKanbanColumn}
          onMoveCard={moveKanbanCard}
          onOpenCard={onOpenCard}
          onRenameColumn={onRenameColumn}
          onReorderColumns={reorderKanbanColumns}
          onSetAddColumnOpen={setIsAddColumnOpen}
          t={t}
          tags={kanbanTags}
          visibleCards={visibleCards}
        />
      )}
      <KanbanCardDetailDialog
        columns={kanbanColumns}
        defaultColumnId={kanbanColumns[0]?.id}
        isSubmitting={isKanbanSubmitting}
        mode="create"
        onClose={() => setIsCreateCardOpen(false)}
        onCreate={onCreateCardFromDialog}
        onCreateTag={createKanbanTag}
        open={isCreateCardOpen}
        t={t}
        tags={kanbanTags}
      />
      <KanbanTagManagerDialog
        isStale={isKanbanStale}
        isSubmitting={isKanbanSubmitting}
        onClose={() => setIsTagManagerOpen(false)}
        onCreateTag={createKanbanTag}
        onDeleteTag={deleteKanbanTag}
        onUpdateTag={updateKanbanTag}
        open={isTagManagerOpen}
        t={t}
        tags={kanbanTags}
      />
      <Outlet />
    </AppShell>
  );
}
