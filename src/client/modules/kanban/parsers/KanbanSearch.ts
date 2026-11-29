export const KanbanDueFilter = {
  All: "all",
  Urgent: "urgent",
} as const;

export type KanbanDueFilter = ValueOf<typeof KanbanDueFilter>;

export type KanbanSearch = {
  q?: string;
  tags?: string[];
  due?: KanbanDueFilter;
};

export function normalizeKanbanSearch(
  search: Record<string, unknown>,
): KanbanSearch {
  const rawQuery = typeof search.q === "string" ? search.q : undefined;
  const rawDue = search.due;
  const due: KanbanDueFilter =
    rawDue === KanbanDueFilter.Urgent
      ? KanbanDueFilter.Urgent
      : KanbanDueFilter.All;
  const tags = normalizeTagList(search.tags);
  return {
    q: rawQuery,
    tags: tags.length > 0 ? tags : undefined,
    due,
  };
}

export function toKanbanRouteSearch(search: KanbanSearch): KanbanSearch {
  const tags = normalizeTagList(search.tags);
  return {
    q: search.q ? search.q : undefined,
    tags: tags.length > 0 ? tags : undefined,
    due: search.due === KanbanDueFilter.Urgent ? search.due : undefined,
  };
}

function normalizeTagList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return [
      ...new Set(
        value
          .filter((item): item is string => typeof item === "string")
          .map((item) => item.trim())
          .filter((item) => item.length > 0),
      ),
    ];
  }
  if (typeof value === "string") {
    return [
      ...new Set(
        value
          .split(",")
          .map((item) => item.trim())
          .filter((item) => item.length > 0),
      ),
    ];
  }
  return [];
}
