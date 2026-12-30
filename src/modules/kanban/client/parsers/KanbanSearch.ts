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
  return toKanbanRouteSearch({
    q: typeof search.q === "string" ? search.q : undefined,
    tags: normalizeTagList(search.tags),
    due:
      search.due === KanbanDueFilter.Urgent
        ? KanbanDueFilter.Urgent
        : undefined,
  });
}

export function toKanbanRouteSearch(search: KanbanSearch): KanbanSearch {
  const tags = normalizeTagList(search.tags);
  return {
    q: search.q === "" ? undefined : search.q,
    tags: tags.length > 0 ? tags : undefined,
    due: search.due === KanbanDueFilter.Urgent ? search.due : undefined,
  };
}

function normalizeTagList(value: unknown): string[] {
  const items = typeof value === "string" ? value.split(",") : value;
  if (!Array.isArray(items)) return [];
  const tags = items
    .filter((item) => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  return [...new Set(tags)];
}
