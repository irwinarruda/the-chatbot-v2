export const KanbanDueUrgency = {
  Overdue: "overdue",
  Today: "today",
  Tomorrow: "tomorrow",
  Soon: "soon",
  Upcoming: "upcoming",
} as const;

export type KanbanDueUrgency = ValueOf<typeof KanbanDueUrgency>;

export interface KanbanDueStatus {
  urgency: KanbanDueUrgency;
  daysUntil: number;
}

const MS_PER_DAY = 86_400_000;
const DUE_SOON_DAYS = 3;
const FOUR_DIGIT_YEAR_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function toKanbanDueDateInputValue(dueDate?: string): string {
  return dueDate?.slice(0, 10) ?? "";
}

export function isKanbanDueDateValid(dueDate: string): boolean {
  return !dueDate || FOUR_DIGIT_YEAR_DATE.test(dueDate);
}

export function toKanbanDueDateRequestValue(dueDate: string): string | null {
  return dueDate.trim() ? dueDate.trim() : null;
}

export function getLocalDateStringOffset(
  daysOffset: number,
  now: Date,
): string {
  const date = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + daysOffset,
  );
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export function getKanbanDueStatus(
  dueDate: string,
  now: Date,
): KanbanDueStatus {
  const [dueYear, dueMonth, dueDay] = dueDate
    .slice(0, 10)
    .split("-")
    .map(Number);
  const dueUtc = Date.UTC(dueYear, dueMonth - 1, dueDay);
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const daysUntil = Math.round((dueUtc - todayUtc) / MS_PER_DAY);
  if (daysUntil < 0) {
    return { urgency: KanbanDueUrgency.Overdue, daysUntil };
  }
  if (daysUntil === 0) {
    return { urgency: KanbanDueUrgency.Today, daysUntil };
  }
  if (daysUntil === 1) {
    return { urgency: KanbanDueUrgency.Tomorrow, daysUntil };
  }
  if (daysUntil <= DUE_SOON_DAYS) {
    return { urgency: KanbanDueUrgency.Soon, daysUntil };
  }
  return { urgency: KanbanDueUrgency.Upcoming, daysUntil };
}

export function isKanbanDueUrgent(urgency: KanbanDueUrgency): boolean {
  return urgency !== KanbanDueUrgency.Upcoming;
}
