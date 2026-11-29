import { useNavigate } from "@tanstack/react-router";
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
  const kanbanBoard = useApp((s) => s.kanbanBoard);
  const kanbanColumns = useApp((s) => s.kanbanColumns);
  const kanbanTags = useApp((s) => s.kanbanTags);
  const kanbanCards = useApp((s) => s.kanbanCards);
  const isKanbanBootstrapping = useApp((s) => s.isKanbanBootstrapping);
  const isKanbanSubmitting = useApp((s) => s.isKanbanSubmitting);
  const createKanbanTag = useApp((s) => s.createKanbanTag);
  const updateKanbanCard = useApp((s) => s.updateKanbanCard);
  const deleteKanbanCard = useApp((s) => s.deleteKanbanCard);

  const dictionary = getDictionary(prefs.locale);
  const t = dictionary.kanbanPage;
  const card = kanbanCards.find((item) => item.id === cardId);

  function onCloseDialog() {
    navigate({ to: "/kanban", search });
  }

  async function onSaveCard(values: KanbanCardFormValues) {
    if (!card) return;
    const updated = await updateKanbanCard(card.id, values);
    if (updated) onCloseDialog();
  }

  async function onDeleteCard() {
    if (!card) return;
    const isDeleted = await deleteKanbanCard(card.id);
    if (isDeleted) onCloseDialog();
  }

  return (
    <KanbanCardDetailDialog
      card={card}
      columns={kanbanColumns}
      isLoading={isKanbanBootstrapping && !kanbanBoard}
      isSubmitting={isKanbanSubmitting}
      mode="edit"
      onClose={onCloseDialog}
      onCreateTag={createKanbanTag}
      onDelete={onDeleteCard}
      onSave={onSaveCard}
      open={Boolean(cardId)}
      t={t}
      tags={kanbanTags}
    />
  );
}
