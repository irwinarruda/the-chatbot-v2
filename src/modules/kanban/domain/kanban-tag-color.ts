export const KanbanTagColor = {
  Neutral: "neutral",
  Blue: "blue",
  Green: "green",
  Amber: "amber",
  Red: "red",
  Teal: "teal",
  Purple: "purple",
} as const;

export type KanbanTagColor = ValueOf<typeof KanbanTagColor>;
