import { describe, expect, test } from "vitest";
import {
  CreateKanbanCardRequestDTO,
  CreateKanbanColumnRequestDTO,
  CreateKanbanTagRequestDTO,
  KanbanBoardResponseDTO,
  KanbanCardItemResponseDTO,
  KanbanCardPositionsResponseDTO,
  MoveKanbanCardRequestDTO,
  ReorderKanbanColumnsRequestDTO,
  UpdateKanbanCardRequestDTO,
} from "~/modules/kanban/contracts/http/kanban";
import { toKanbanBoardResponse } from "~/modules/kanban/contracts/http/kanban-mapper";
import { KanbanBoard } from "~/modules/kanban/domain/kanban-board";
import {
  KanbanCard,
  MAX_KANBAN_CARD_DESCRIPTION_LENGTH,
} from "~/modules/kanban/domain/kanban-card";
import { KanbanColumn } from "~/modules/kanban/domain/kanban-column";
import { KanbanTag } from "~/modules/kanban/domain/kanban-tag";
import { KanbanTagColor } from "~/modules/kanban/domain/kanban-tag-color";
import { calendarDate } from "~/shared/domain/calendar-date";

const userId = "11111111-1111-4111-8111-111111111111";
const columnId = "22222222-2222-4222-8222-222222222222";
const tagId = "33333333-3333-4333-8333-333333333333";

describe("Kanban HTTP contracts", () => {
  test("accepts valid column, tag, card, and move payloads", () => {
    expect(CreateKanbanColumnRequestDTO.parse({ name: "  Review  " })).toEqual({
      name: "Review",
    });
    expect(
      ReorderKanbanColumnsRequestDTO.parse({ columnIds: [columnId] }),
    ).toEqual({ columnIds: [columnId] });
    expect(
      CreateKanbanTagRequestDTO.parse({ name: "Work", color: "blue" }),
    ).toEqual({ name: "Work", color: "blue" });
    expect(
      CreateKanbanCardRequestDTO.parse({
        columnId,
        title: "Write docs",
        description: "- [ ] Add examples",
        dueDate: "2026-12-01",
        tagIds: [tagId],
        placement: "top",
      }),
    ).toMatchObject({
      columnId,
      title: "Write docs",
      dueDate: "2026-12-01",
      placement: "top",
    });
    expect(
      UpdateKanbanCardRequestDTO.parse({
        dueDate: null,
        tagIds: [],
      }),
    ).toEqual({ dueDate: null, tagIds: [] });
    expect(MoveKanbanCardRequestDTO.parse({ columnId, position: 0 })).toEqual({
      columnId,
      position: 0,
    });
  });

  test("rejects invalid column, tag, card, and move payloads", () => {
    expect(() =>
      UpdateKanbanCardRequestDTO.parse({ dueDate: "12026-03-01" }),
    ).toThrow();
    expect(() => CreateKanbanColumnRequestDTO.parse({ name: "   " })).toThrow();
    expect(() =>
      ReorderKanbanColumnsRequestDTO.parse({ columnIds: [] }),
    ).toThrow();
    expect(() =>
      CreateKanbanTagRequestDTO.parse({ name: "Work", color: "magenta" }),
    ).toThrow();
    expect(() =>
      CreateKanbanCardRequestDTO.parse({
        columnId: "not-a-uuid",
        title: "Bad column",
      }),
    ).toThrow();
    expect(() =>
      CreateKanbanCardRequestDTO.parse({
        columnId,
        title: "Oversized description",
        description: "a".repeat(MAX_KANBAN_CARD_DESCRIPTION_LENGTH + 1),
      }),
    ).toThrow();
    expect(() =>
      MoveKanbanCardRequestDTO.parse({ columnId, position: -1 }),
    ).toThrow();
  });

  test("keeps only the identity and place of a moved card", () => {
    const id = "44444444-4444-4444-8444-444444444444";
    expect(
      KanbanCardPositionsResponseDTO.parse({
        positions: [{ id, columnId, position: 1, title: "Not sent" }],
      }),
    ).toEqual({ positions: [{ id, columnId, position: 1 }] });
    expect(() =>
      KanbanCardPositionsResponseDTO.parse({
        positions: [{ id, position: 1 }],
      }),
    ).toThrow();
  });

  test("answers a saved card with the card and the positions it changed", () => {
    const card = {
      id: "44444444-4444-4444-8444-444444444444",
      columnId,
      title: "Ship board",
      description: "**Details**",
      position: 0,
      tagIds: [tagId],
      createdAt: "2026-11-01T12:00:00.000Z",
      updatedAt: "2026-11-01T12:00:00.000Z",
    };
    const positions = [{ id: card.id, columnId, position: 0 }];
    expect(KanbanCardItemResponseDTO.parse({ card, positions })).toEqual({
      card,
      positions,
    });
    expect(() => KanbanCardItemResponseDTO.parse({ card })).toThrow();
  });

  test("round-trips domain entities through the board mapper", () => {
    const board = new KanbanBoard({ idUser: userId, isDefault: true });
    const column = new KanbanColumn({
      idBoard: board.id,
      name: "To Do",
      position: 0,
    });
    const tag = new KanbanTag({
      idBoard: board.id,
      name: "Urgent",
      color: KanbanTagColor.Red,
    });
    const card = new KanbanCard({
      idBoard: board.id,
      idColumn: column.id,
      title: "Ship kanban",
      description: "**Ready** to review",
      dueDate: calendarDate("2026-12-05"),
      position: 0,
      tagIds: [tag.id],
    });

    const response = KanbanBoardResponseDTO.parse(
      toKanbanBoardResponse({
        board,
        columns: [column],
        tags: [tag],
        cards: [card],
      }),
    );

    expect(response).toMatchObject({
      id: board.id,
      name: "Kanban",
      columns: [{ id: column.id, name: "To Do", position: 0 }],
      tags: [{ id: tag.id, name: "Urgent", color: "red" }],
      cards: [
        {
          id: card.id,
          columnId: column.id,
          title: "Ship kanban",
          description: "**Ready** to review",
          dueDate: "2026-12-05T12:00:00.000Z",
          position: 0,
          tagIds: [tag.id],
        },
      ],
    });
  });
});
