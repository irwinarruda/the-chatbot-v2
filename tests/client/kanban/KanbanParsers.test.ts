import { describe, expect, test } from "vitest";
import {
  applyKanbanCardMove,
  applyKanbanColumnReorder,
  resolveKanbanDropTarget,
  resolveUnfilteredCardPosition,
} from "~/modules/kanban/client/app/entities/KanbanBoard";
import {
  getKanbanDueStatus,
  getLocalDateStringOffset,
  isKanbanDueDateValid,
  KanbanDueUrgency,
} from "~/modules/kanban/client/parsers/KanbanDueDate";
import { filterKanbanCards } from "~/modules/kanban/client/parsers/KanbanFilters";
import { toggleMarkdownChecklistItem } from "~/modules/kanban/client/parsers/KanbanMarkdown";
import {
  KanbanDueFilter,
  normalizeKanbanSearch,
  toKanbanRouteSearch,
} from "~/modules/kanban/client/parsers/KanbanSearch";
import type {
  KanbanCardResponseDTO,
  KanbanColumnResponseDTO,
} from "~/modules/kanban/contracts/http/kanban";

const colA = "11111111-1111-4111-8111-111111111111";
const colB = "22222222-2222-4222-8222-222222222222";
const tagWork = "33333333-3333-4333-8333-333333333333";
const tagUrgent = "44444444-4444-4444-8444-444444444444";
const now = new Date(2026, 10, 29, 15, 0, 0);

function makeCard(
  overrides: Partial<KanbanCardResponseDTO> & { id: string; title: string },
): KanbanCardResponseDTO {
  return {
    columnId: colA,
    description: "",
    position: 0,
    tagIds: [],
    createdAt: "2026-11-01T12:00:00.000Z",
    updatedAt: "2026-11-01T12:00:00.000Z",
    ...overrides,
  };
}

describe("KanbanDueDate", () => {
  test("takes a due date only with a four-digit year, or none at all", () => {
    expect(isKanbanDueDateValid("")).toBe(true);
    expect(isKanbanDueDateValid("2026-03-01")).toBe(true);
    expect(isKanbanDueDateValid("9999-12-31")).toBe(true);
    expect(isKanbanDueDateValid("12026-03-01")).toBe(false);
    expect(isKanbanDueDateValid("275760-09-13")).toBe(false);
  });

  test("classifies overdue, today, tomorrow, soon, and upcoming dates", () => {
    expect(getKanbanDueStatus("2026-11-27T12:00:00.000Z", now)).toEqual({
      urgency: KanbanDueUrgency.Overdue,
      daysUntil: -2,
    });
    expect(getKanbanDueStatus("2026-11-29T12:00:00.000Z", now)).toEqual({
      urgency: KanbanDueUrgency.Today,
      daysUntil: 0,
    });
    expect(getKanbanDueStatus("2026-11-30T12:00:00.000Z", now)).toEqual({
      urgency: KanbanDueUrgency.Tomorrow,
      daysUntil: 1,
    });
    expect(getKanbanDueStatus("2026-12-02T12:00:00.000Z", now)).toEqual({
      urgency: KanbanDueUrgency.Soon,
      daysUntil: 3,
    });
    expect(getKanbanDueStatus("2026-12-10T12:00:00.000Z", now)).toEqual({
      urgency: KanbanDueUrgency.Upcoming,
      daysUntil: 11,
    });
  });

  test("computes local date offsets cleanly across month boundaries", () => {
    expect(getLocalDateStringOffset(0, now)).toBe("2026-11-29");
    expect(getLocalDateStringOffset(2, now)).toBe("2026-12-01");
  });
});

describe("KanbanSearch", () => {
  test("normalizes comma-separated and array tag params and strips defaults", () => {
    expect(
      normalizeKanbanSearch({
        q: "invoice",
        tags: `${tagWork}, ${tagUrgent}, ${tagWork}`,
        due: "urgent",
      }),
    ).toEqual({
      q: "invoice",
      tags: [tagWork, tagUrgent],
      due: KanbanDueFilter.Urgent,
    });
    expect(
      toKanbanRouteSearch({ q: "", tags: [], due: KanbanDueFilter.All }),
    ).toEqual({ q: undefined, tags: undefined, due: undefined });
  });
});

describe("KanbanFilters", () => {
  const cards = [
    makeCard({
      id: "c1",
      title: "Send invoice",
      description: "Reconcile Nubank wire",
      dueDate: "2026-11-28T12:00:00.000Z",
      tagIds: [tagWork, tagUrgent],
    }),
    makeCard({
      id: "c2",
      title: "Plan trip",
      description: "Book train to Lisbon",
      dueDate: "2026-12-20T12:00:00.000Z",
      tagIds: [tagWork],
      position: 1,
    }),
  ];

  test("matches titles, markdown descriptions, multi-tags, and urgent deadlines", () => {
    expect(
      filterKanbanCards(
        cards,
        { q: "lisbon", tagIds: [], due: KanbanDueFilter.All },
        now,
      ).map((card) => card.id),
    ).toEqual(["c2"]);

    expect(
      filterKanbanCards(
        cards,
        { q: "", tagIds: [tagWork, tagUrgent], due: KanbanDueFilter.All },
        now,
      ).map((card) => card.id),
    ).toEqual(["c1"]);

    expect(
      filterKanbanCards(
        cards,
        { q: "", tagIds: [], due: KanbanDueFilter.Urgent },
        now,
      ).map((card) => card.id),
    ).toEqual(["c1"]);
  });
});

describe("KanbanBoardOrder", () => {
  test("reorders columns densely and moves cards within and across columns", () => {
    const columns: KanbanColumnResponseDTO[] = [
      {
        id: colA,
        name: "To Do",
        position: 0,
        createdAt: "2026-11-01T12:00:00.000Z",
        updatedAt: "2026-11-01T12:00:00.000Z",
      },
      {
        id: colB,
        name: "Done",
        position: 1,
        createdAt: "2026-11-01T12:00:00.000Z",
        updatedAt: "2026-11-01T12:00:00.000Z",
      },
    ];
    expect(
      applyKanbanColumnReorder(columns, [colB, colA]).map((col) => [
        col.id,
        col.position,
      ]),
    ).toEqual([
      [colB, 0],
      [colA, 1],
    ]);

    const cards = [
      makeCard({ id: "c1", columnId: colA, title: "One", position: 0 }),
      makeCard({ id: "c2", columnId: colA, title: "Two", position: 1 }),
      makeCard({ id: "c3", columnId: colB, title: "Three", position: 0 }),
    ];
    const moved = applyKanbanCardMove(cards, "c1", colB, 0);
    expect(
      moved.map((card) => [card.id, card.columnId, card.position]),
    ).toEqual([
      ["c1", colB, 0],
      ["c2", colA, 0],
      ["c3", colB, 1],
    ]);
  });

  test("resolves unfiltered position accurately and treats no-op filtered drops as unchanged", () => {
    const allCards = [
      makeCard({ id: "c1", columnId: colA, title: "Hidden 1", position: 0 }),
      makeCard({ id: "c2", columnId: colA, title: "Visible A", position: 1 }),
      makeCard({ id: "c3", columnId: colA, title: "Hidden 2", position: 2 }),
      makeCard({ id: "c4", columnId: colA, title: "Visible B", position: 3 }),
    ];
    expect(
      resolveUnfilteredCardPosition(allCards, colA, "c5", "c4", false),
    ).toBe(3);
    expect(
      resolveUnfilteredCardPosition(allCards, colA, "c5", "c2", true),
    ).toBe(2);

    const visibleCards = [allCards[1], allCards[3]];
    expect(
      resolveKanbanDropTarget({
        activeCardId: "c2",
        allCards,
        hasActiveFilters: true,
        originColumnId: colA,
        originPosition: 1,
        originVisibleIndex: 0,
        workingCards: visibleCards,
      }),
    ).toBeUndefined();

    const swappedVisible = applyKanbanCardMove(visibleCards, "c2", colA, 1);
    expect(
      resolveKanbanDropTarget({
        activeCardId: "c2",
        allCards,
        hasActiveFilters: true,
        originColumnId: colA,
        originPosition: 1,
        originVisibleIndex: 0,
        workingCards: swappedVisible,
      }),
    ).toEqual({ columnId: colA, position: 3 });

    const movedToEmptyCol = applyKanbanCardMove(visibleCards, "c2", colB, 0);
    expect(
      resolveKanbanDropTarget({
        activeCardId: "c2",
        allCards,
        hasActiveFilters: true,
        originColumnId: colA,
        originPosition: 1,
        originVisibleIndex: 0,
        workingCards: movedToEmptyCol,
      }),
    ).toEqual({ columnId: colB, position: 0 });
  });
});

describe("KanbanMarkdown", () => {
  test("toggles GFM checklist items by rendered index and ignores fenced code blocks", () => {
    const markdown = [
      "- [ ] First item",
      "```md",
      "- [ ] Inside code fence",
      "```",
      "- [X] Second item",
    ].join("\n");

    const checkedFirst = toggleMarkdownChecklistItem(markdown, 0);
    expect(checkedFirst).toContain("- [x] First item");
    expect(checkedFirst).toContain("- [ ] Inside code fence");

    const uncheckedSecond = toggleMarkdownChecklistItem(checkedFirst, 1);
    expect(uncheckedSecond).toContain("- [ ] Second item");
    expect(uncheckedSecond).toContain("- [ ] Inside code fence");

    expect(toggleMarkdownChecklistItem(markdown, 5)).toBe(markdown);
    expect(toggleMarkdownChecklistItem(markdown, -1)).toBe(markdown);
  });
});
