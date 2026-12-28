import { KanbanBoard } from "~/modules/kanban/domain/kanban-board";
import {
  KanbanCard,
  parseKanbanCardPosition,
} from "~/modules/kanban/domain/kanban-card";
import {
  DEFAULT_KANBAN_COLUMN_NAMES,
  KanbanColumn,
} from "~/modules/kanban/domain/kanban-column";
import {
  type CreateKanbanCardDTO,
  type CreateKanbanTagDTO,
  type KanbanBoardSnapshotDTO,
  type KanbanCardChangeDTO,
  KanbanCardPlacement,
  type KanbanCardPositionDTO,
  type MoveKanbanCardDTO,
  type UpdateKanbanCardDTO,
  type UpdateKanbanTagDTO,
} from "~/modules/kanban/domain/kanban-commands";
import { KanbanTag } from "~/modules/kanban/domain/kanban-tag";
import type { KanbanRepository } from "~/modules/kanban/server/repositories/kanban.repository";
import type {
  DatabaseGateway,
  DatabaseGatewaySql,
} from "~/server/shared/database/database";
import {
  ConflictException,
  NotFoundException,
} from "~/server/shared/errors/application-errors";
import { assertValid } from "~/shared/domain/domain-errors";
import { Locale } from "~/shared/domain/prefs";

export class KanbanService {
  constructor(
    private readonly database: DatabaseGateway,
    private readonly kanban: KanbanRepository,
    private readonly clock: () => Date,
  ) {}

  async getBoard(
    idUser: string,
    locale: Locale = Locale.English,
  ): Promise<KanbanBoardSnapshotDTO> {
    const board = await this.ensureDefaultBoard(idUser, locale);
    const { columns, tags, cards } = await this.kanban.getBoardContents(
      board.id,
    );
    return { board, columns, tags, cards };
  }

  async createColumn(idUser: string, name: string): Promise<KanbanColumn> {
    return this.changeBoard(idUser, async (board, sql) => {
      const existing = await this.kanban.listColumns(board.id, sql);
      const column = new KanbanColumn({
        idBoard: board.id,
        name,
        position: existing.length,
      });
      await this.kanban.createColumn(column, sql);
      return column;
    });
  }

  async renameColumn(
    idUser: string,
    columnId: string,
    name: string,
  ): Promise<KanbanColumn> {
    return this.changeBoard(idUser, async (board, sql) => {
      const column = await this.kanban.getColumn(board.id, columnId, sql);
      if (!column) throw new NotFoundException("Kanban column not found");
      column.rename(name);
      await this.kanban.saveColumn(column, sql);
      return column;
    });
  }

  async reorderColumns(
    idUser: string,
    columnIds: string[],
  ): Promise<KanbanColumn[]> {
    return this.changeBoard(idUser, async (board, sql) => {
      const existing = await this.kanban.listColumns(board.id, sql);
      const existingIds = new Set(existing.map((column) => column.id));
      const uniqueIds = new Set(columnIds);
      assertValid(
        uniqueIds.size === columnIds.length &&
          uniqueIds.size === existingIds.size &&
          columnIds.every((id) => existingIds.has(id)),
        "Column reorder must include every column on the board exactly once",
      );
      await this.kanban.updateColumnPositions(
        board.id,
        columnIds,
        this.clock(),
        sql,
      );
      return this.kanban.listColumns(board.id, sql);
    });
  }

  async deleteColumn(
    idUser: string,
    columnId: string,
  ): Promise<KanbanColumn[]> {
    return this.changeBoard(idUser, async (board, sql) => {
      const isDeleted = await this.kanban.deleteColumn(board.id, columnId, sql);
      if (!isDeleted) throw new NotFoundException("Kanban column not found");
      const remaining = await this.kanban.listColumns(board.id, sql);
      await this.kanban.updateColumnPositions(
        board.id,
        remaining.map((column) => column.id),
        this.clock(),
        sql,
      );
      return this.kanban.listColumns(board.id, sql);
    });
  }

  async createTag(dto: CreateKanbanTagDTO): Promise<KanbanTag> {
    return this.changeBoard(dto.idUser, async (board, sql) => {
      const tag = new KanbanTag({
        idBoard: board.id,
        name: dto.name,
        color: dto.color,
      });
      const isCreated = await this.kanban.createTag(tag, sql);
      if (!isCreated) {
        throw new ConflictException("A tag with this name already exists");
      }
      return tag;
    });
  }

  async updateTag(dto: UpdateKanbanTagDTO): Promise<KanbanTag> {
    return this.changeBoard(dto.idUser, async (board, sql) => {
      const tag = await this.kanban.getTag(board.id, dto.id, sql);
      if (!tag) throw new NotFoundException("Kanban tag not found");
      if (dto.name !== undefined) {
        tag.rename(dto.name);
        const duplicate = await this.kanban.findTagByLowerName(
          board.id,
          tag.name,
          sql,
        );
        if (duplicate && duplicate.id !== tag.id) {
          throw new ConflictException("A tag with this name already exists");
        }
      }
      if (dto.color !== undefined) {
        tag.recolor(dto.color);
      }
      await this.kanban.saveTag(tag, sql);
      return tag;
    });
  }

  async deleteTag(idUser: string, tagId: string): Promise<void> {
    return this.changeBoard(idUser, async (board, sql) => {
      const isDeleted = await this.kanban.deleteTag(board.id, tagId, sql);
      if (!isDeleted) throw new NotFoundException("Kanban tag not found");
    });
  }

  async createCard(dto: CreateKanbanCardDTO): Promise<KanbanCardChangeDTO> {
    return this.changeBoard(dto.idUser, async (board, sql) => {
      const column = await this.kanban.getColumn(board.id, dto.columnId, sql);
      if (!column) throw new NotFoundException("Kanban column not found");
      const tagIds = await this.validateBoardTagIds(
        board.id,
        dto.tagIds ?? [],
        sql,
      );
      const columnCardIds = await this.kanban.listColumnCardIds(
        board.id,
        column.id,
        sql,
      );
      const isTop = dto.placement === KanbanCardPlacement.Top;
      const card = new KanbanCard({
        idBoard: board.id,
        idColumn: column.id,
        title: dto.title,
        description: dto.description,
        dueDate: dto.dueDate,
        position: isTop ? 0 : columnCardIds.length,
        tagIds,
      });
      await this.kanban.createCard(card, sql);
      if (card.tagIds.length > 0) {
        await this.kanban.replaceCardTags(card.id, card.tagIds, sql);
      }
      if (!isTop || columnCardIds.length === 0) return { card, positions: [] };
      const positions = await this.reindexCards(
        board.id,
        column.id,
        [card.id, ...columnCardIds],
        this.clock(),
        sql,
      );
      return { card, positions };
    });
  }

  async updateCard(dto: UpdateKanbanCardDTO): Promise<KanbanCardChangeDTO> {
    return this.changeBoard(dto.idUser, async (board, sql) => {
      const card = await this.kanban.getCard(board.id, dto.id, sql);
      if (!card) throw new NotFoundException("Kanban card not found");
      const previousColumnId = card.idColumn;
      if (dto.title !== undefined) card.rename(dto.title);
      if (dto.description !== undefined) {
        card.updateDescription(dto.description);
      }
      if (dto.dueDate !== undefined) {
        card.reschedule(dto.dueDate ?? undefined);
      }
      if (dto.tagIds !== undefined) {
        const validatedTagIds = await this.validateBoardTagIds(
          board.id,
          dto.tagIds,
          sql,
        );
        card.setTags(validatedTagIds);
      }
      let positions: KanbanCardPositionDTO[] = [];
      if (dto.columnId && dto.columnId !== previousColumnId) {
        const targetColumn = await this.kanban.getColumn(
          board.id,
          dto.columnId,
          sql,
        );
        if (!targetColumn) {
          throw new NotFoundException("Kanban column not found");
        }
        const sourceIds = await this.kanban.listColumnCardIds(
          board.id,
          previousColumnId,
          sql,
        );
        const targetIds = await this.kanban.listColumnCardIds(
          board.id,
          targetColumn.id,
          sql,
        );
        card.moveTo(targetColumn.id, targetIds.length);
        await this.kanban.saveCard(card, sql);
        positions = await this.reindexCards(
          board.id,
          previousColumnId,
          sourceIds.filter((id) => id !== card.id),
          this.clock(),
          sql,
        );
      } else {
        await this.kanban.saveCard(card, sql);
      }
      if (dto.tagIds !== undefined) {
        await this.kanban.replaceCardTags(card.id, card.tagIds, sql);
      }
      return { card, positions };
    });
  }

  async moveCard(dto: MoveKanbanCardDTO): Promise<KanbanCardPositionDTO[]> {
    const position = parseKanbanCardPosition(dto.position);
    return this.changeBoard(dto.idUser, async (board, sql) => {
      const card = await this.kanban.getCard(board.id, dto.id, sql);
      if (!card) throw new NotFoundException("Kanban card not found");
      const targetColumn = await this.kanban.getColumn(
        board.id,
        dto.columnId,
        sql,
      );
      if (!targetColumn) {
        throw new NotFoundException("Kanban column not found");
      }
      const sourceColumnId = card.idColumn;
      const now = this.clock();
      const sourceIds = await this.kanban.listColumnCardIds(
        board.id,
        sourceColumnId,
        sql,
      );
      const nextSourceIds = sourceIds.filter((id) => id !== card.id);
      if (sourceColumnId === targetColumn.id) {
        nextSourceIds.splice(position, 0, card.id);
        return this.reindexCards(
          board.id,
          sourceColumnId,
          nextSourceIds,
          now,
          sql,
        );
      }
      const targetIds = await this.kanban.listColumnCardIds(
        board.id,
        targetColumn.id,
        sql,
      );
      const nextTargetIds = targetIds.filter((id) => id !== card.id);
      const nextIndex = Math.min(position, nextTargetIds.length);
      nextTargetIds.splice(nextIndex, 0, card.id);
      await this.kanban.moveCardToColumn(
        board.id,
        card.id,
        targetColumn.id,
        nextIndex,
        now,
        sql,
      );
      return [
        ...(await this.reindexCards(
          board.id,
          sourceColumnId,
          nextSourceIds,
          now,
          sql,
        )),
        ...(await this.reindexCards(
          board.id,
          targetColumn.id,
          nextTargetIds,
          now,
          sql,
        )),
      ];
    });
  }

  async deleteCard(
    idUser: string,
    cardId: string,
  ): Promise<KanbanCardPositionDTO[]> {
    return this.changeBoard(idUser, async (board, sql) => {
      const card = await this.kanban.getCard(board.id, cardId, sql);
      if (!card) throw new NotFoundException("Kanban card not found");
      await this.kanban.deleteCard(board.id, cardId, sql);
      const remaining = await this.kanban.listColumnCardIds(
        board.id,
        card.idColumn,
        sql,
      );
      return this.reindexCards(
        board.id,
        card.idColumn,
        remaining,
        this.clock(),
        sql,
      );
    });
  }

  private async changeBoard<T>(
    idUser: string,
    change: (board: KanbanBoard, sql: DatabaseGatewaySql) => Promise<T>,
  ): Promise<T> {
    const board = await this.ensureDefaultBoard(idUser);
    return this.database.transaction(async (sql) => {
      await this.kanban.lockBoard(board.id, sql);
      return change(board, sql);
    });
  }

  private async ensureDefaultBoard(
    idUser: string,
    locale: Locale = Locale.English,
  ): Promise<KanbanBoard> {
    const existing = await this.kanban.findDefaultBoardByUser(idUser);
    if (existing) return existing;
    return this.database.transaction(async (sql) => {
      const board = new KanbanBoard({ idUser, isDefault: true });
      const isCreated = await this.kanban.insertBoardIfNoDefault(board, sql);
      if (isCreated) {
        const names = DEFAULT_KANBAN_COLUMN_NAMES[locale];
        const defaultColumns = names.map(
          (name, position) =>
            new KanbanColumn({
              idBoard: board.id,
              name,
              position,
            }),
        );
        await this.kanban.createColumns(defaultColumns, sql);
        return board;
      }
      const concurrent = await this.kanban.findDefaultBoardByUser(idUser, sql);
      if (!concurrent) {
        throw new NotFoundException("Kanban board not found");
      }
      return concurrent;
    });
  }

  private async validateBoardTagIds(
    idBoard: string,
    tagIds: string[],
    sql: DatabaseGatewaySql,
  ): Promise<string[]> {
    const uniqueTagIds = [...new Set(tagIds)];
    if (uniqueTagIds.length === 0) return [];
    const boardTags = await this.kanban.listTags(idBoard, sql);
    const orderedTagIds = boardTags
      .map((tag) => tag.id)
      .filter((id) => uniqueTagIds.includes(id));
    assertValid(
      orderedTagIds.length === uniqueTagIds.length,
      "One or more tags do not belong to this board",
    );
    return orderedTagIds;
  }

  private async reindexCards(
    idBoard: string,
    columnId: string,
    orderedCardIds: string[],
    now: Date,
    sql: DatabaseGatewaySql,
  ): Promise<KanbanCardPositionDTO[]> {
    await this.kanban.reindexColumnCards(
      idBoard,
      columnId,
      orderedCardIds,
      now,
      sql,
    );
    return orderedCardIds.map((id, position) => ({ id, columnId, position }));
  }
}
