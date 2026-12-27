import { describe, expect, test } from "vitest";
import { CreateKanbanCardToolDTO } from "~/contracts/tools/kanban/create-kanban-card";
import { CreateKanbanTagToolDTO } from "~/contracts/tools/kanban/create-kanban-tag";
import { MoveKanbanCardToolDTO } from "~/contracts/tools/kanban/move-kanban-card";
import { UpdateKanbanCardToolDTO } from "~/contracts/tools/kanban/update-kanban-card";
import { UpdateKanbanTagToolDTO } from "~/contracts/tools/kanban/update-kanban-tag";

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
    expect(CreateKanbanCardToolDTO.parse(card)).toEqual(card);
    for (const patch of [
      { title: "  " },
      { due_date: "2026-02-30" },
      { tag_ids: ["casa"] },
      { placement: "middle" },
    ]) {
      expect(
        CreateKanbanCardToolDTO.safeParse({ ...card, ...patch }).success,
      ).toBe(false);
    }
  });

  test("accept an update that only clears something, and reject an empty or contradictory one", () => {
    expect(UpdateKanbanCardToolDTO.parse({ card_id: id, tag_ids: [] })).toEqual(
      { card_id: id, tag_ids: [] },
    );
    expect(
      UpdateKanbanCardToolDTO.parse({ card_id: id, clear_due_date: true }),
    ).toEqual({ card_id: id, clear_due_date: true });
    expect(() => UpdateKanbanCardToolDTO.parse({ card_id: id })).toThrow(
      "Send at least one field to change",
    );
    expect(() =>
      UpdateKanbanCardToolDTO.parse({
        card_id: id,
        due_date: "2026-12-30",
        clear_due_date: true,
      }),
    ).toThrow("Send due_date or clear_due_date, not both");
    expect(() => UpdateKanbanTagToolDTO.parse({ tag_id: id })).toThrow(
      "Send at least one field to change",
    );
  });

  test("reject an unknown tag color and a negative position", () => {
    expect(
      CreateKanbanTagToolDTO.safeParse({ name: "Casa", color: "pink" }).success,
    ).toBe(false);
    expect(
      MoveKanbanCardToolDTO.safeParse({
        card_id: id,
        column_id: id,
        position: -1,
      }).success,
    ).toBe(false);
  });
});
