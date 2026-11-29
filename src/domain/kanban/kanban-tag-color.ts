export const KanbanTagColor = {
  Neutral: "neutral",
  Brand: "brand",
  Blue: "blue",
  Green: "green",
  Amber: "amber",
  Red: "red",
  Teal: "teal",
  Purple: "purple",
} as const;

export type KanbanTagColor = ValueOf<typeof KanbanTagColor>;

export const KANBAN_TAG_COLORS: readonly KanbanTagColor[] =
  Object.values(KanbanTagColor);

export function isKanbanTagColor(value: string): value is KanbanTagColor {
  return KANBAN_TAG_COLORS.includes(value as KanbanTagColor);
}
