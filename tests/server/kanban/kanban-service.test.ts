import { describe, expect, test, vi } from "vitest";
import type { KanbanBoard } from "~/modules/kanban/domain/kanban-board";
import type { KanbanCard } from "~/modules/kanban/domain/kanban-card";
import type { KanbanColumn } from "~/modules/kanban/domain/kanban-column";
import { KanbanCardPlacement } from "~/modules/kanban/domain/kanban-commands";
import type { KanbanTag } from "~/modules/kanban/domain/kanban-tag";
import { KanbanTagColor } from "~/modules/kanban/domain/kanban-tag-color";
import type { KanbanRepository } from "~/modules/kanban/server/repositories/kanban.repository";
import { KanbanService } from "~/modules/kanban/server/services/kanban.service";
import type {
  DatabaseGateway,
  DatabaseGatewaySql,
} from "~/server/shared/database/database";
import {
  ConflictException,
  NotFoundException,
} from "~/server/shared/errors/application-errors";
import { ValidationException } from "~/shared/domain/domain-errors";

const userId = "11111111-1111-4111-8111-111111111111";

class FakeDatabase implements DatabaseGateway {
  readonly sql = {} as DatabaseGatewaySql;

  json(): never {
    throw new Error("Unused in fake");
  }

  async transaction<T>(
    cb: (sql: DatabaseGatewaySql) => T | Promise<T>,
  ): Promise<T> {
    return cb(this.sql);
  }
}

class FakeKanbanRepository {
  boards: KanbanBoard[] = [];
  columns: KanbanColumn[] = [];
  tags: KanbanTag[] = [];
  cards: KanbanCard[] = [];
  lockCount = 0;

  async findDefaultBoardByUser(idUser: string) {
    return this.boards.find((board) => board.idUser === idUser);
  }

  async lockBoard() {
    this.lockCount += 1;
  }

  async getBoardContents(idBoard: string) {
    return {
      columns: await this.listColumns(idBoard),
      tags: await this.listTags(idBoard),
      cards: await this.listCards(idBoard),
    };
  }

  async insertBoardIfNoDefault(board: KanbanBoard) {
    if (
      this.boards.some((item) => item.idUser === board.idUser && item.isDefault)
    ) {
      return false;
    }
    this.boards.push(board);
    return true;
  }

  async listColumns(idBoard: string) {
    return this.columns
      .filter((column) => column.idBoard === idBoard)
      .sort((a, b) => a.position - b.position);
  }

  async getColumn(idBoard: string, idColumn: string) {
    return this.columns.find(
      (column) => column.idBoard === idBoard && column.id === idColumn,
    );
  }

  async createColumn(column: KanbanColumn) {
    this.columns.push(column);
  }

  async createColumns(columns: KanbanColumn[]) {
    this.columns.push(...columns);
  }

  async saveColumn(column: KanbanColumn) {
    this.columns = this.columns.map((item) =>
      item.id === column.id ? column : item,
    );
  }

  async updateColumnPositions(idBoard: string, orderedIds: string[]) {
    orderedIds.forEach((id, position) => {
      const column = this.columns.find(
        (item) => item.idBoard === idBoard && item.id === id,
      );
      if (column) column.position = position;
    });
  }

  async deleteColumn(idBoard: string, idColumn: string) {
    const before = this.columns.length;
    this.columns = this.columns.filter(
      (item) => !(item.idBoard === idBoard && item.id === idColumn),
    );
    this.cards = this.cards.filter((card) => card.idColumn !== idColumn);
    return this.columns.length < before;
  }

  async listTags(idBoard: string) {
    return this.tags
      .filter((tag) => tag.idBoard === idBoard)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async getTag(idBoard: string, idTag: string) {
    return this.tags.find((tag) => tag.idBoard === idBoard && tag.id === idTag);
  }

  async findTagByLowerName(idBoard: string, name: string) {
    const lower = name.toLowerCase();
    return this.tags.find(
      (tag) => tag.idBoard === idBoard && tag.name.toLowerCase() === lower,
    );
  }

  async createTag(tag: KanbanTag) {
    const duplicate = await this.findTagByLowerName(tag.idBoard, tag.name);
    if (duplicate) return false;
    this.tags.push(tag);
    return true;
  }

  async saveTag(tag: KanbanTag) {
    this.tags = this.tags.map((item) => (item.id === tag.id ? tag : item));
  }

  async deleteTag(idBoard: string, idTag: string) {
    const before = this.tags.length;
    this.tags = this.tags.filter(
      (tag) => !(tag.idBoard === idBoard && tag.id === idTag),
    );
    for (const card of this.cards) {
      card.setTags(card.tagIds.filter((id) => id !== idTag));
    }
    return this.tags.length < before;
  }

  async listCards(idBoard: string) {
    return this.cards
      .filter((card) => card.idBoard === idBoard)
      .sort((a, b) => a.position - b.position);
  }

  async listColumnCardIds(idBoard: string, idColumn: string) {
    return this.cards
      .filter((card) => card.idBoard === idBoard && card.idColumn === idColumn)
      .sort((a, b) => a.position - b.position)
      .map((card) => card.id);
  }

  async getCard(idBoard: string, idCard: string) {
    return this.cards.find(
      (card) => card.idBoard === idBoard && card.id === idCard,
    );
  }

  async createCard(card: KanbanCard) {
    this.cards.push(card);
  }

  async saveCard(card: KanbanCard) {
    this.cards = this.cards.map((item) => (item.id === card.id ? card : item));
  }

  async replaceCardTags(idCard: string, tagIds: string[]) {
    const card = this.cards.find((item) => item.id === idCard);
    if (card) card.setTags(tagIds);
  }

  async moveCardToColumn(
    idBoard: string,
    idCard: string,
    idColumn: string,
    position: number,
  ) {
    const card = this.cards.find(
      (item) => item.idBoard === idBoard && item.id === idCard,
    );
    if (card) card.moveTo(idColumn, position);
  }

  async reindexColumnCards(
    idBoard: string,
    idColumn: string,
    orderedCardIds: string[],
  ) {
    orderedCardIds.forEach((id, position) => {
      const card = this.cards.find(
        (item) =>
          item.idBoard === idBoard &&
          item.idColumn === idColumn &&
          item.id === id,
      );
      if (card) card.moveTo(idColumn, position);
    });
  }

  async deleteCard(idBoard: string, idCard: string) {
    const before = this.cards.length;
    this.cards = this.cards.filter(
      (card) => !(card.idBoard === idBoard && card.id === idCard),
    );
    return this.cards.length < before;
  }
}

function createService() {
  const repository = new FakeKanbanRepository();
  const service = new KanbanService(
    new FakeDatabase(),
    repository as unknown as KanbanRepository,
    () => new Date(),
  );
  return { repository, service };
}

describe("KanbanService", () => {
  test("provisions localized starter columns on first read", async () => {
    const { service } = createService();
    const enSnapshot = await service.getBoard(userId, "en");
    expect(enSnapshot.columns.map((column) => column.name)).toEqual([
      "To Do",
      "In Progress",
      "Done",
    ]);

    const ptSnapshot = await service.getBoard(
      "22222222-2222-4222-8222-222222222222",
      "pt-BR",
    );
    expect(ptSnapshot.columns.map((column) => column.name)).toEqual([
      "A Fazer",
      "Em Andamento",
      "Concluído",
    ]);
  });

  test("validates column reorder permutations strictly and locks the board", async () => {
    const { repository, service } = createService();
    const { columns } = await service.getBoard(userId);

    await expect(
      service.reorderColumns(userId, [columns[0].id]),
    ).rejects.toThrow(ValidationException);
    await expect(
      service.reorderColumns(userId, [
        columns[0].id,
        columns[0].id,
        columns[2].id,
      ]),
    ).rejects.toThrow(ValidationException);

    const reordered = await service.reorderColumns(userId, [
      columns[2].id,
      columns[0].id,
      columns[1].id,
    ]);
    expect(reordered.map((column) => column.name)).toEqual([
      "Done",
      "To Do",
      "In Progress",
    ]);
    expect(repository.lockCount).toBeGreaterThan(0);
  });

  test("enforces unique board tag names on create and rename and validates card tags", async () => {
    const { service } = createService();
    const { columns } = await service.getBoard(userId);
    await service.createTag({
      idUser: userId,
      name: "Work",
      color: KanbanTagColor.Blue,
    });
    const personal = await service.createTag({
      idUser: userId,
      name: "Personal",
      color: KanbanTagColor.Green,
    });

    await expect(
      service.createTag({
        idUser: userId,
        name: "work",
        color: KanbanTagColor.Green,
      }),
    ).rejects.toThrow(ConflictException);

    await expect(
      service.updateTag({
        idUser: userId,
        id: personal.id,
        name: "WORK",
      }),
    ).rejects.toThrow(ConflictException);

    await expect(
      service.createCard({
        idUser: userId,
        columnId: columns[0].id,
        title: "Unknown tag",
        tagIds: ["99999999-9999-4999-8999-999999999999"],
      }),
    ).rejects.toThrow(ValidationException);
  });

  test("inserts cards at top or bottom and clears due date only on explicit null", async () => {
    const { service } = createService();
    const { columns } = await service.getBoard(userId);
    const first = await service.createCard({
      idUser: userId,
      columnId: columns[0].id,
      title: "First",
      dueDate: new Date("2026-12-01T12:00:00.000Z"),
    });
    await service.createCard({
      idUser: userId,
      columnId: columns[0].id,
      title: "Top card",
      placement: KanbanCardPlacement.Top,
    });

    expect(
      (await service.getBoard(userId)).cards
        .filter((card) => card.idColumn === columns[0].id)
        .map((card) => [card.title, card.position]),
    ).toEqual([
      ["Top card", 0],
      ["First", 1],
    ]);

    const preserved = await service.updateCard({
      idUser: userId,
      id: first.card.id,
      title: "First renamed",
    });
    expect(preserved.card.dueDate?.toISOString()).toBe(
      "2026-12-01T12:00:00.000Z",
    );

    const cleared = await service.updateCard({
      idUser: userId,
      id: first.card.id,
      dueDate: null,
    });
    expect(cleared.card.dueDate).toBeUndefined();
  });

  test("moves cards across columns and compacts both columns densely", async () => {
    const { service } = createService();
    const { columns } = await service.getBoard(userId);
    const a = await service.createCard({
      idUser: userId,
      columnId: columns[0].id,
      title: "A",
    });
    await service.createCard({
      idUser: userId,
      columnId: columns[0].id,
      title: "B",
    });
    await service.createCard({
      idUser: userId,
      columnId: columns[1].id,
      title: "C",
    });

    await service.moveCard({
      idUser: userId,
      id: a.card.id,
      columnId: columns[1].id,
      position: 0,
    });
    const { cards: moved } = await service.getBoard(userId);

    expect(
      moved
        .filter((card) => card.idColumn === columns[0].id)
        .map((card) => [card.title, card.position]),
    ).toEqual([["B", 0]]);
    expect(
      moved
        .filter((card) => card.idColumn === columns[1].id)
        .map((card) => [card.title, card.position]),
    ).toEqual([
      ["A", 0],
      ["C", 1],
    ]);
  });

  test("answers a card write with that card and the positions it changed", async () => {
    const { repository, service } = createService();
    const { columns } = await service.getBoard(userId);
    const [todo, doing] = columns;
    const readBoard = vi.spyOn(repository, "listCards");
    const { card: a, positions: none } = await service.createCard({
      idUser: userId,
      columnId: todo.id,
      title: "A",
    });
    const { card: b, positions: shifted } = await service.createCard({
      idUser: userId,
      columnId: todo.id,
      title: "B",
      placement: KanbanCardPlacement.Top,
    });
    expect(none).toEqual([]);
    expect(shifted).toEqual([
      { id: b.id, columnId: todo.id, position: 0 },
      { id: a.id, columnId: todo.id, position: 1 },
    ]);

    const edited = await service.updateCard({
      idUser: userId,
      id: a.id,
      description: "Edited",
    });
    expect(edited.card.description).toBe("Edited");
    expect(edited.positions).toEqual([]);

    const recolumned = await service.updateCard({
      idUser: userId,
      id: b.id,
      columnId: doing.id,
    });
    expect(recolumned.card).toMatchObject({ idColumn: doing.id, position: 0 });
    expect(recolumned.positions).toEqual([
      { id: a.id, columnId: todo.id, position: 0 },
    ]);

    expect(
      await service.moveCard({
        idUser: userId,
        id: a.id,
        columnId: doing.id,
        position: 0,
      }),
    ).toEqual([
      { id: a.id, columnId: doing.id, position: 0 },
      { id: b.id, columnId: doing.id, position: 1 },
    ]);
    expect(await service.deleteCard(userId, a.id)).toEqual([
      { id: b.id, columnId: doing.id, position: 0 },
    ]);
    expect(readBoard).not.toHaveBeenCalled();
  });

  test("rejects missing column or card references", async () => {
    const { service } = createService();
    await service.getBoard(userId);
    const missingId = "99999999-9999-4999-8999-999999999999";

    await expect(service.deleteColumn(userId, missingId)).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.deleteCard(userId, missingId)).rejects.toThrow(
      NotFoundException,
    );
  });
});
