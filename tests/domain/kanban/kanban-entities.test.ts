import { describe, expect, test } from "vitest";
import { KanbanBoard } from "~/modules/kanban/domain/kanban-board";
import {
  KanbanCard,
  MAX_KANBAN_CARD_DESCRIPTION_LENGTH,
} from "~/modules/kanban/domain/kanban-card";
import { KanbanColumn } from "~/modules/kanban/domain/kanban-column";
import { KanbanTag } from "~/modules/kanban/domain/kanban-tag";
import { KanbanTagColor } from "~/modules/kanban/domain/kanban-tag-color";
import { ValidationException } from "~/shared/domain/domain-errors";

const userId = "11111111-1111-4111-8111-111111111111";
const boardId = "22222222-2222-4222-8222-222222222222";
const columnId = "33333333-3333-4333-8333-333333333333";
const secondColumnId = "44444444-4444-4444-8444-444444444444";
const tagIdA = "55555555-5555-4555-8555-555555555555";
const tagIdB = "66666666-6666-4666-8666-666666666666";

describe("KanbanBoard", () => {
  test("creates a board with a default name and supports renaming", () => {
    const board = new KanbanBoard({ idUser: userId, isDefault: true });
    expect(board.name).toBe("Kanban");
    expect(board.isDefault).toBe(true);

    board.rename("  Daily Flow  ");
    expect(board.name).toBe("Daily Flow");
    expect(board.toJSON().name).toBe("Daily Flow");
  });

  test("rejects missing owners and blank or overly long names", () => {
    expect(() => new KanbanBoard({ idUser: "" })).toThrow(ValidationException);
    expect(() => new KanbanBoard({ idUser: userId, name: "   " })).toThrow(
      ValidationException,
    );
    expect(
      () => new KanbanBoard({ idUser: userId, name: "a".repeat(121) }),
    ).toThrow(ValidationException);
  });
});

describe("KanbanColumn", () => {
  test("creates, renames, and restores a column", () => {
    const column = new KanbanColumn({
      idBoard: boardId,
      name: "  In Progress ",
      position: 1,
    });
    expect(column.name).toBe("In Progress");
    expect(column.position).toBe(1);

    column.rename("Doing");
    expect(column.name).toBe("Doing");

    const restored = KanbanColumn.restore({
      id: column.id,
      idBoard: boardId,
      name: column.name,
      position: column.position,
      createdAt: column.createdAt,
      updatedAt: column.updatedAt,
    });
    expect(restored.toJSON()).toEqual(column.toJSON());
  });

  test("rejects invalid column names and negative or fractional positions", () => {
    expect(
      () => new KanbanColumn({ idBoard: "", name: "Backlog", position: 0 }),
    ).toThrow(ValidationException);
    expect(
      () => new KanbanColumn({ idBoard: boardId, name: "   ", position: 0 }),
    ).toThrow(ValidationException);
    expect(
      () =>
        new KanbanColumn({ idBoard: boardId, name: "Backlog", position: -1 }),
    ).toThrow(ValidationException);
    expect(
      () =>
        new KanbanColumn({ idBoard: boardId, name: "Backlog", position: 1.5 }),
    ).toThrow(ValidationException);
  });
});

describe("KanbanTag", () => {
  test("creates, renames, and recolors a tag", () => {
    const tag = new KanbanTag({
      idBoard: boardId,
      name: "  Urgent ",
      color: KanbanTagColor.Red,
    });
    expect(tag.name).toBe("Urgent");
    expect(tag.color).toBe(KanbanTagColor.Red);

    tag.rename("Priority");
    tag.recolor(KanbanTagColor.Amber);
    expect(tag.toJSON()).toMatchObject({
      name: "Priority",
      color: KanbanTagColor.Amber,
    });
  });

  test("rejects blank names and unsupported colors", () => {
    expect(
      () =>
        new KanbanTag({
          idBoard: boardId,
          name: " ",
          color: KanbanTagColor.Blue,
        }),
    ).toThrow(ValidationException);
    expect(
      () =>
        new KanbanTag({
          idBoard: boardId,
          name: "Work",
          color: "neon-pink" as KanbanTagColor,
        }),
    ).toThrow(ValidationException);
  });
});

describe("KanbanCard", () => {
  test("preserves Markdown formatting verbatim and deduplicates tags", () => {
    const markdown = "## Checklist\n\n- [ ] Call bank\n  - Confirm wire\n";
    const dueDate = new Date("2026-11-30T12:00:00.000Z");
    const card = new KanbanCard({
      idBoard: boardId,
      idColumn: columnId,
      title: "  Wire transfer  ",
      description: markdown,
      dueDate,
      position: 0,
      tagIds: [tagIdA, tagIdB, tagIdA],
    });
    expect(card.title).toBe("Wire transfer");
    expect(card.description).toBe(markdown);
    expect(card.tagIds).toEqual([tagIdA, tagIdB]);
    expect(card.dueDate?.toISOString()).toBe("2026-11-30T12:00:00.000Z");

    card.moveTo(secondColumnId, 2);
    card.reschedule(undefined);
    card.setTags([tagIdB]);
    expect(card.toJSON()).toMatchObject({
      columnId: secondColumnId,
      position: 2,
      dueDate: undefined,
      tagIds: [tagIdB],
    });
  });

  test("rejects blank titles, oversized descriptions, invalid dates, and negative positions", () => {
    expect(
      () =>
        new KanbanCard({
          idBoard: boardId,
          idColumn: columnId,
          title: "   ",
          position: 0,
        }),
    ).toThrow(ValidationException);
    expect(
      () =>
        new KanbanCard({
          idBoard: boardId,
          idColumn: columnId,
          title: "Too long",
          description: "x".repeat(MAX_KANBAN_CARD_DESCRIPTION_LENGTH + 1),
          position: 0,
        }),
    ).toThrow(ValidationException);
    expect(
      () =>
        new KanbanCard({
          idBoard: boardId,
          idColumn: columnId,
          title: "Task",
          dueDate: new Date("not-a-date"),
          position: 0,
        }),
    ).toThrow(ValidationException);
    const card = new KanbanCard({
      idBoard: boardId,
      idColumn: columnId,
      title: "Task",
      dueDate: new Date("9999-12-31T12:00:00.000Z"),
      position: 0,
    });
    expect(() =>
      card.reschedule(new Date("+012026-03-01T12:00:00.000Z")),
    ).toThrow("Kanban card due date must have a four-digit year");
    expect(card.toJSON().dueDate).toBe("9999-12-31T12:00:00.000Z");
    expect(
      () =>
        new KanbanCard({
          idBoard: boardId,
          idColumn: columnId,
          title: "Task",
          position: -1,
        }),
    ).toThrow(ValidationException);
  });
});
