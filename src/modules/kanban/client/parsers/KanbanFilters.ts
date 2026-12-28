import type { KanbanCardResponseDTO } from "~/modules/kanban/contracts/http/kanban";
import { getKanbanDueStatus, isKanbanDueUrgent } from "./KanbanDueDate";
import { KanbanDueFilter } from "./KanbanSearch";

export interface KanbanFilterCriteria {
  q: string;
  tagIds: string[];
  due: KanbanDueFilter;
}

export function filterKanbanCards(
  cards: KanbanCardResponseDTO[],
  criteria: KanbanFilterCriteria,
  now: Date,
): KanbanCardResponseDTO[] {
  const query = criteria.q.trim().toLowerCase();
  const hasTagFilter = criteria.tagIds.length > 0;
  const isUrgentOnly = criteria.due === KanbanDueFilter.Urgent;
  return cards.filter((card) => {
    if (query) {
      const matchesTitle = card.title.toLowerCase().includes(query);
      const matchesDescription = card.description.toLowerCase().includes(query);
      if (!matchesTitle && !matchesDescription) return false;
    }
    if (hasTagFilter) {
      const cardTagSet = new Set(card.tagIds);
      if (!criteria.tagIds.every((tagId) => cardTagSet.has(tagId))) {
        return false;
      }
    }
    if (isUrgentOnly) {
      if (!card.dueDate) return false;
      const status = getKanbanDueStatus(card.dueDate, now);
      if (!isKanbanDueUrgent(status.urgency)) return false;
    }
    return true;
  });
}
