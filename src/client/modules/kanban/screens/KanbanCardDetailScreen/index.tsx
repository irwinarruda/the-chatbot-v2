import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import {
  KanbanCardDetailDialog,
  type KanbanCardFormValues,
} from "~/client/modules/kanban/components/KanbanCardDetailDialog";
import type { KanbanSearch } from "~/client/modules/kanban/parsers/KanbanSearch";
import { usePrefs } from "~/client/shared/hooks/usePrefs";
import { getDictionary } from "~/client/shared/i18n/dictionary";
import { useApp } from "~/client/shared/stores/app";

export function KanbanCardDetailScreen({
  cardId,
  search,
}: {
  cardId: string;
  search: KanbanSearch;
}) {
  const navigate = useNavigate();
  const prefs = usePrefs();
  const kanbanColumns = useApp((s) => s.kanbanColumns);
  const kanbanTags = useApp((s) => s.kanbanTags);
  const kanbanCards = useApp((s) => s.kanbanCards);
  const isKanbanBootstrapping = useApp((s) => s.isKanbanBootstrapping);
  const isKanbanStale = useApp((s) => s.isKanbanStale);
  const isKanbanSubmitting = useApp((s) => s.isKanbanSubmitting);
  const bootstrapKanban = useApp((s) => s.bootstrapKanban);
  const createKanbanTag = useApp((s) => s.createKanbanTag);
  const updateKanbanCard = useApp((s) => s.updateKanbanCard);
  const deleteKanbanCard = useApp((s) => s.deleteKanbanCard);
  const isOnScreenRef = useRef(false);

  const dictionary = getDictionary(prefs.locale);
  const t = dictionary.kanbanPage;
  const card = isKanbanStale
    ? undefined
    : kanbanCards.find((item) => item.id === cardId);

  function onCloseDialog() {
    if (!isOnScreenRef.current) return;
    navigate({ to: "/kanban", search });
  }

  async function onUpdateCard(patch: Partial<KanbanCardFormValues>) {
    const updated = await updateKanbanCard(cardId, patch);
    return Boolean(updated);
  }

  async function onDeleteCard() {
    if (!card) return;
    const isDeleted = await deleteKanbanCard(card.id);
    if (isDeleted) onCloseDialog();
  }

  useEffect(() => {
    isOnScreenRef.current = true;
    return () => {
      isOnScreenRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (isKanbanStale && !isKanbanBootstrapping) void bootstrapKanban();
  }, []);

  return (
    <KanbanCardDetailDialog
      card={card}
      columns={kanbanColumns}
      hasLoadError={isKanbanStale}
      isLoading={isKanbanBootstrapping}
      isSubmitting={isKanbanSubmitting}
      key={cardId}
      mode="edit"
      onClose={onCloseDialog}
      onCreateTag={createKanbanTag}
      onDelete={onDeleteCard}
      onUpdate={onUpdateCard}
      open={Boolean(cardId)}
      t={t}
      tags={kanbanTags}
    />
  );
}
