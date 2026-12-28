import { describe, expect, test } from "vitest";
import { createKanbanCard } from "~/modules/kanban/contracts/tools/create-kanban-card";
import { createKanbanTag } from "~/modules/kanban/contracts/tools/create-kanban-tag";
import { moveKanbanCard } from "~/modules/kanban/contracts/tools/move-kanban-card";
import { updateKanbanCard } from "~/modules/kanban/contracts/tools/update-kanban-card";
import { updateKanbanTag } from "~/modules/kanban/contracts/tools/update-kanban-tag";

const id = "d8749e8c-57a9-4b9c-b6f7-392238f63312";

describe("Kanban tool inputs", () => {
  test("accept a card with tags and a due date, and reject a blank title or a bad date", () => {
    const card = {
      column_id: id,
      title: "Trocar o filtro",
      due_date: "2026-12-30",
      tag_ids: [id],
      placement: "top",
    };
    expect(createKanbanCard.inputSchema.parse(card)).toEqual(card);
    for (const patch of [
      { title: "  " },
      { due_date: "2026-02-30" },
      { due_date: "12026-03-01" },
      { tag_ids: ["casa"] },
      { placement: "middle" },
    ]) {
      expect(
        createKanbanCard.inputSchema.safeParse({ ...card, ...patch }).success,
      ).toBe(false);
    }
  });

  test("accept an update that only clears something, and reject an empty or contradictory one", () => {
    expect(
      updateKanbanCard.inputSchema.parse({ card_id: id, tag_ids: [] }),
    ).toEqual({ card_id: id, tag_ids: [] });
    expect(
      updateKanbanCard.inputSchema.parse({ card_id: id, clear_due_date: true }),
    ).toEqual({ card_id: id, clear_due_date: true });
    expect(() => updateKanbanCard.inputSchema.parse({ card_id: id })).toThrow(
      "Send at least one field to change",
    );
    expect(() =>
      updateKanbanCard.inputSchema.parse({
        card_id: id,
        due_date: "2026-12-30",
        clear_due_date: true,
      }),
    ).toThrow("Send due_date or clear_due_date, not both");
    expect(() => updateKanbanTag.inputSchema.parse({ tag_id: id })).toThrow(
      "Send at least one field to change",
    );
  });

  test("reject an unknown tag color and a negative position", () => {
    expect(
      createKanbanTag.inputSchema.safeParse({ name: "Casa", color: "pink" })
        .success,
    ).toBe(false);
    expect(
      moveKanbanCard.inputSchema.safeParse({
        card_id: id,
        column_id: id,
        position: -1,
      }).success,
    ).toBe(false);
  });
});
