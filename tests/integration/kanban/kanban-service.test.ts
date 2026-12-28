import { KanbanCardPlacement } from "~/modules/kanban/domain/kanban-commands";
import { KanbanTagColor } from "~/modules/kanban/domain/kanban-tag-color";
import {
  ConflictException,
  NotFoundException,
} from "~/server/shared/errors/application-errors";
import { orquestrator } from "~/tests/support/orchestrator";

describe("KanbanService (PostgreSQL)", () => {
  beforeEach(async () => {
    await orquestrator.clearDatabase();
  });

  test("lazily creates one default board even under concurrent initial loads", async () => {
    const user = await orquestrator.createUser();
    const [first, second] = await Promise.all([
      orquestrator.kanbanService.getBoard(user.id),
      orquestrator.kanbanService.getBoard(user.id),
    ]);

    expect(first.board.id).toBe(second.board.id);
    expect(first.columns.map((column) => column.name)).toEqual([
      "To Do",
      "In Progress",
      "Done",
    ]);
  });

  test("serializes concurrent card moves so neither move overwrites the other", async () => {
    const user = await orquestrator.createUser();
    const { columns } = await orquestrator.kanbanService.getBoard(user.id);
    const cardX = await orquestrator.kanbanService.createCard({
      idUser: user.id,
      columnId: columns[0].id,
      title: "Card X",
    });
    const cardY = await orquestrator.kanbanService.createCard({
      idUser: user.id,
      columnId: columns[0].id,
      title: "Card Y",
    });
    const cardZ = await orquestrator.kanbanService.createCard({
      idUser: user.id,
      columnId: columns[0].id,
      title: "Card Z",
    });

    await Promise.all([
      orquestrator.kanbanService.moveCard({
        idUser: user.id,
        id: cardX.card.id,
        columnId: columns[1].id,
        position: 0,
      }),
      orquestrator.kanbanService.moveCard({
        idUser: user.id,
        id: cardZ.card.id,
        columnId: columns[0].id,
        position: 0,
      }),
    ]);

    const finalBoard = await orquestrator.kanbanService.getBoard(user.id);
    const movedX = finalBoard.cards.find((card) => card.id === cardX.card.id);
    const col0Cards = finalBoard.cards
      .filter((card) => card.idColumn === columns[0].id)
      .map((card) => [card.id, card.position]);

    expect(movedX?.idColumn).toBe(columns[1].id);
    expect(movedX?.position).toBe(0);
    expect(col0Cards).toEqual([
      [cardZ.card.id, 0],
      [cardY.card.id, 1],
    ]);
  });

  test("manages columns, reorders them, and cascades cards when a column is deleted", async () => {
    const user = await orquestrator.createUser();
    const initial = await orquestrator.kanbanService.getBoard(user.id);
    const review = await orquestrator.kanbanService.createColumn(
      user.id,
      "Review",
    );
    expect(review.position).toBe(3);

    const renamed = await orquestrator.kanbanService.renameColumn(
      user.id,
      review.id,
      "QA Review",
    );
    expect(renamed.name).toBe("QA Review");

    await orquestrator.kanbanService.createCard({
      idUser: user.id,
      columnId: review.id,
      title: "Temporary card",
    });

    const reordered = await orquestrator.kanbanService.reorderColumns(user.id, [
      review.id,
      initial.columns[0].id,
      initial.columns[1].id,
      initial.columns[2].id,
    ]);
    expect(reordered.map((column) => [column.name, column.position])).toEqual([
      ["QA Review", 0],
      ["To Do", 1],
      ["In Progress", 2],
      ["Done", 3],
    ]);

    const afterDelete = await orquestrator.kanbanService.deleteColumn(
      user.id,
      review.id,
    );
    expect(afterDelete.map((column) => [column.name, column.position])).toEqual(
      [
        ["To Do", 0],
        ["In Progress", 1],
        ["Done", 2],
      ],
    );

    const snapshot = await orquestrator.kanbanService.getBoard(user.id);
    expect(snapshot.cards).toHaveLength(0);
  });

  test("creates colored tags, attaches many tags to a card, and cleans up on tag deletion", async () => {
    const user = await orquestrator.createUser();
    const { columns } = await orquestrator.kanbanService.getBoard(user.id);
    const urgent = await orquestrator.kanbanService.createTag({
      idUser: user.id,
      name: "Urgent",
      color: KanbanTagColor.Red,
    });
    const work = await orquestrator.kanbanService.createTag({
      idUser: user.id,
      name: "Work",
      color: KanbanTagColor.Blue,
    });

    await expect(
      orquestrator.kanbanService.createTag({
        idUser: user.id,
        name: "URGENT",
        color: KanbanTagColor.Amber,
      }),
    ).rejects.toThrow(ConflictException);

    const updatedTag = await orquestrator.kanbanService.updateTag({
      idUser: user.id,
      id: work.id,
      name: "Deep Work",
      color: KanbanTagColor.Teal,
    });
    expect(updatedTag.name).toBe("Deep Work");
    expect(updatedTag.color).toBe(KanbanTagColor.Teal);

    const created = await orquestrator.kanbanService.createCard({
      idUser: user.id,
      columnId: columns[0].id,
      title: "Write release notes",
      description: "## Highlights\n\n- **Kanban** board\n- `Markdown` cards",
      dueDate: new Date("2026-12-03T12:00:00.000Z"),
      tagIds: [urgent.id, work.id],
    });
    expect(created.card.tagIds).toEqual([work.id, urgent.id]);
    expect(created.card.description).toContain("## Highlights");

    await orquestrator.kanbanService.deleteTag(user.id, urgent.id);
    const snapshot = await orquestrator.kanbanService.getBoard(user.id);
    expect(snapshot.cards[0].tagIds).toEqual([work.id]);
  });

  test("creates, edits, moves across columns, and deletes cards with dense positions", async () => {
    const user = await orquestrator.createUser();
    const { columns } = await orquestrator.kanbanService.getBoard(user.id);

    const cardA = await orquestrator.kanbanService.createCard({
      idUser: user.id,
      columnId: columns[0].id,
      title: "Card A",
    });
    const cardB = await orquestrator.kanbanService.createCard({
      idUser: user.id,
      columnId: columns[0].id,
      title: "Card B",
      placement: KanbanCardPlacement.Top,
    });
    const cardC = await orquestrator.kanbanService.createCard({
      idUser: user.id,
      columnId: columns[1].id,
      title: "Card C",
    });

    const positions = await orquestrator.kanbanService.moveCard({
      idUser: user.id,
      id: cardB.card.id,
      columnId: columns[1].id,
      position: 1,
    });
    const { cards: moved } = await orquestrator.kanbanService.getBoard(user.id);
    expect(positions).toHaveLength(moved.length);
    expect(positions).toEqual(
      expect.arrayContaining(
        moved.map(({ id, idColumn, position }) => ({
          id,
          columnId: idColumn,
          position,
        })),
      ),
    );
    expect(
      moved
        .filter((card) => card.idColumn === columns[0].id)
        .map((card) => [card.title, card.position]),
    ).toEqual([["Card A", 0]]);
    expect(
      moved
        .filter((card) => card.idColumn === columns[1].id)
        .map((card) => [card.title, card.position]),
    ).toEqual([
      ["Card C", 0],
      ["Card B", 1],
    ]);

    const updated = await orquestrator.kanbanService.updateCard({
      idUser: user.id,
      id: cardA.card.id,
      title: "Card A updated",
      columnId: columns[1].id,
      dueDate: new Date("2026-12-10T12:00:00.000Z"),
    });
    expect(updated.card.idColumn).toBe(columns[1].id);
    expect(updated.card.position).toBe(2);

    await orquestrator.kanbanService.deleteCard(user.id, cardC.card.id);
    const { cards: afterDelete } = await orquestrator.kanbanService.getBoard(
      user.id,
    );
    expect(
      afterDelete
        .filter((card) => card.idColumn === columns[1].id)
        .map((card) => [card.title, card.position]),
    ).toEqual([
      ["Card B", 0],
      ["Card A updated", 1],
    ]);
  });

  test("isolates boards, columns, tags, and cards between users", async () => {
    const owner = await orquestrator.createUser();
    const otherUser = await orquestrator.createUser();
    const ownerBoard = await orquestrator.kanbanService.getBoard(owner.id);
    const ownerTag = await orquestrator.kanbanService.createTag({
      idUser: owner.id,
      name: "Private",
      color: KanbanTagColor.Purple,
    });
    const ownerCard = await orquestrator.kanbanService.createCard({
      idUser: owner.id,
      columnId: ownerBoard.columns[0].id,
      title: "Secret task",
    });

    await expect(
      orquestrator.kanbanService.renameColumn(
        otherUser.id,
        ownerBoard.columns[0].id,
        "Hijacked",
      ),
    ).rejects.toThrow(NotFoundException);
    await expect(
      orquestrator.kanbanService.deleteTag(otherUser.id, ownerTag.id),
    ).rejects.toThrow(NotFoundException);
    await expect(
      orquestrator.kanbanService.deleteCard(otherUser.id, ownerCard.card.id),
    ).rejects.toThrow(NotFoundException);
  });
});
