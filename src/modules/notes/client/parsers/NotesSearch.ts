import { z } from "zod";

const NotesSearch = z.object({
  q: z.string().trim().min(1).optional().catch(undefined),
});

export type NotesSearch = z.infer<typeof NotesSearch>;

export function normalizeNotesSearch(
  search: Record<string, unknown>,
): NotesSearch {
  return NotesSearch.parse(search);
}

export function toNotesSearch(query: string): NotesSearch {
  if (!query) return {};
  return { q: query };
}
