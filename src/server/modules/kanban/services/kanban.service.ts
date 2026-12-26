import { KanbanBoard } from "~/domain/kanban/kanban-board";
import { KanbanCard } from "~/domain/kanban/kanban-card";
import {
  DEFAULT_KANBAN_COLUMN_NAMES_BY_LOCALE,
  KanbanColumn,
  type KanbanDefaultLocale,
} from "~/domain/kanban/kanban-column";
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
} from "~/domain/kanban/kanban-commands";
import { KanbanTag } from "~/domain/kanban/kanban-tag";
import { ValidationException } from "~/domain/shared/domain-errors";
import type { KanbanRepository } from "~/server/modules/kanban/repositories/kanban.repository";
import type {
  DatabaseGateway,
  DatabaseGatewaySql,
} from "~/server/shared/database/database";
import {
  ConflictException,
  NotFoundException,
} from "~/server/shared/errors/application-errors";

export class KanbanService {
  constructor(
    private readonly database: DatabaseGateway,
    private readonly repository: KanbanRepository,
  ) {}

  async getBoard(
    idUser: string,
    locale: KanbanDefaultLocale = "en",
  ): Promise<KanbanBoardSnapshotDTO> {
    const board = await this.ensureDefaultBoard(idUser, locale);
    const { columns, tags, cards } = await this.repository.getBoardContents(
      board.id,
    );
    return { board, columns, tags, cards };
  }

  async createColumn(idUser: string, name: string): Promise<KanbanColumn> {
    const board = await this.ensureDefaultBoard(idUser);
    return this.database.transaction(async (sql) => {
      await this.repository.lockBoard(board.id, sql);
      const existing = await this.repository.listColumns(board.id, sql);
      const column = new KanbanColumn({
        idBoard: board.id,
        name,
        position: existing.length,
      });
      await this.repository.createColumn(column, sql);
      return column;
    });
  }

  async renameColumn(
    idUser: string,
    columnId: string,
    name: string,
  ): Promise<KanbanColumn> {
    const board = await this.ensureDefaultBoard(idUser);
    return this.database.transaction(async (sql) => {
      await this.repository.lockBoard(board.id, sql);
      const column = await this.repository.getColumn(board.id, columnId, sql);
      if (!column) throw new NotFoundException("Kanban column not found");
      column.rename(name);
      await this.repository.saveColumn(column, sql);
      return column;
    });
  }

  async reorderColumns(
    idUser: string,
    columnIds: string[],
  ): Promise<KanbanColumn[]> {
    const board = await this.ensureDefaultBoard(idUser);
    return this.database.transaction(async (sql) => {
      await this.repository.lockBoard(board.id, sql);
      const existing = await this.repository.listColumns(board.id, sql);
      const existingIds = new Set(existing.map((column) => column.id));
      const uniqueIds = new Set(columnIds);
      if (
        uniqueIds.size !== columnIds.length ||
        uniqueIds.size !== existingIds.size ||
        columnIds.some((id) => !existingIds.has(id))
      ) {
        throw new ValidationException(
          "Column reorder must include every column on the board exactly once",
        );
      }
      await this.repository.updateColumnPositions(
        board.id,
        columnIds,
        new Date(),
        sql,
      );
      return this.repository.listColumns(board.id, sql);
    });
  }

  async deleteColumn(
    idUser: string,
    columnId: string,
  ): Promise<KanbanColumn[]> {
    const board = await this.ensureDefaultBoard(idUser);
    return this.database.transaction(async (sql) => {
      await this.repository.lockBoard(board.id, sql);
      const isDeleted = await this.repository.deleteColumn(
        board.id,
        columnId,
        sql,
      );
      if (!isDeleted) throw new NotFoundException("Kanban column not found");
      const remaining = await this.repository.listColumns(board.id, sql);
      await this.repository.updateColumnPositions(
        board.id,
        remaining.map((column) => column.id),
        new Date(),
        sql,
      );
      return this.repository.listColumns(board.id, sql);
    });
  }

  async createTag(dto: CreateKanbanTagDTO): Promise<KanbanTag> {
    const board = await this.ensureDefaultBoard(dto.idUser);
    return this.database.transaction(async (sql) => {
      await this.repository.lockBoard(board.id, sql);
      const tag = new KanbanTag({
        idBoard: board.id,
        name: dto.name,
        color: dto.color,
      });
      const isCreated = await this.repository.createTag(tag, sql);
      if (!isCreated) {
        throw new ConflictException("A tag with this name already exists");
      }
      return tag;
    });
  }

  async updateTag(dto: UpdateKanbanTagDTO): Promise<KanbanTag> {
    const board = await this.ensureDefaultBoard(dto.idUser);
    return this.database.transaction(async (sql) => {
      await this.repository.lockBoard(board.id, sql);
      const tag = await this.repository.getTag(board.id, dto.id, sql);
      if (!tag) throw new NotFoundException("Kanban tag not found");
      if (dto.name !== undefined) {
        tag.rename(dto.name);
        const duplicate = await this.repository.findTagByLowerName(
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
      await this.repository.saveTag(tag, sql);
      return tag;
    });
  }

  async deleteTag(idUser: string, tagId: string): Promise<void> {
    const board = await this.ensureDefaultBoard(idUser);
    await this.database.transaction(async (sql) => {
      await this.repository.lockBoard(board.id, sql);
      const isDeleted = await this.repository.deleteTag(board.id, tagId, sql);
      if (!isDeleted) throw new NotFoundException("Kanban tag not found");
    });
  }

  async createCard(dto: CreateKanbanCardDTO): Promise<KanbanCardChangeDTO> {
    const board = await this.ensureDefaultBoard(dto.idUser);
    return this.database.transaction(async (sql) => {
      await this.repository.lockBoard(board.id, sql);
      const column = await this.repository.getColumn(
        board.id,
        dto.columnId,
        sql,
      );
      if (!column) throw new NotFoundException("Kanban column not found");
      const tagIds = await this.validateBoardTagIds(
        board.id,
        dto.tagIds ?? [],
        sql,
      );
      const columnCardIds = await this.repository.listColumnCardIds(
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
      await this.repository.createCard(card, sql);
      if (card.tagIds.length > 0) {
        await this.repository.replaceCardTags(card.id, card.tagIds, sql);
      }
      if (!isTop || columnCardIds.length === 0) return { card, positions: [] };
      const orderedIds = [card.id, ...columnCardIds];
      await this.repository.reindexColumnCards(
        board.id,
        column.id,
        orderedIds,
        new Date(),
        sql,
      );
      return { card, positions: toPositions(column.id, orderedIds) };
    });
  }

  async updateCard(dto: UpdateKanbanCardDTO): Promise<KanbanCardChangeDTO> {
    const board = await this.ensureDefaultBoard(dto.idUser);
    return this.database.transaction(async (sql) => {
      await this.repository.lockBoard(board.id, sql);
      const card = await this.repository.getCard(board.id, dto.id, sql);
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
      const isMovingColumn =
        dto.columnId !== undefined && dto.columnId !== previousColumnId;
      if (isMovingColumn && dto.columnId) {
        const targetColumn = await this.repository.getColumn(
          board.id,
          dto.columnId,
          sql,
        );
        if (!targetColumn) {
          throw new NotFoundException("Kanban column not found");
        }
        const sourceIds = await this.repository.listColumnCardIds(
          board.id,
          previousColumnId,
          sql,
        );
        const targetIds = await this.repository.listColumnCardIds(
          board.id,
          targetColumn.id,
          sql,
        );
        card.moveTo(targetColumn.id, targetIds.length);
        await this.repository.saveCard(card, sql);
        const remainingSourceIds = sourceIds.filter((id) => id !== card.id);
        positions = toPositions(previousColumnId, remainingSourceIds);
        await this.repository.reindexColumnCards(
          board.id,
          previousColumnId,
          remainingSourceIds,
          new Date(),
          sql,
        );
      } else {
        await this.repository.saveCard(card, sql);
      }
      if (dto.tagIds !== undefined) {
        await this.repository.replaceCardTags(card.id, card.tagIds, sql);
      }
      return { card, positions };
    });
  }

  async moveCard(dto: MoveKanbanCardDTO): Promise<KanbanCardPositionDTO[]> {
    if (!Number.isInteger(dto.position) || dto.position < 0) {
      throw new ValidationException(
        "Kanban card position must be a non-negative integer",
      );
    }
    const board = await this.ensureDefaultBoard(dto.idUser);
    return this.database.transaction(async (sql) => {
      await this.repository.lockBoard(board.id, sql);
      const card = await this.repository.getCard(board.id, dto.id, sql);
      if (!card) throw new NotFoundException("Kanban card not found");
      const targetColumn = await this.repository.getColumn(
        board.id,
        dto.columnId,
        sql,
      );
      if (!targetColumn) {
        throw new NotFoundException("Kanban column not found");
      }
      const sourceColumnId = card.idColumn;
      const now = new Date();
      if (sourceColumnId === targetColumn.id) {
        const columnCardIds = await this.repository.listColumnCardIds(
          board.id,
          sourceColumnId,
          sql,
        );
        const orderedIds = columnCardIds.filter((id) => id !== card.id);
        const nextIndex = Math.min(dto.position, orderedIds.length);
        orderedIds.splice(nextIndex, 0, card.id);
        await this.repository.reindexColumnCards(
          board.id,
          sourceColumnId,
          orderedIds,
          now,
          sql,
        );
        return toPositions(sourceColumnId, orderedIds);
      } else {
        const sourceIds = await this.repository.listColumnCardIds(
          board.id,
          sourceColumnId,
          sql,
        );
        const targetIds = await this.repository.listColumnCardIds(
          board.id,
          targetColumn.id,
          sql,
        );
        const nextSourceIds = sourceIds.filter((id) => id !== card.id);
        const nextTargetIds = targetIds.filter((id) => id !== card.id);
        const nextIndex = Math.min(dto.position, nextTargetIds.length);
        nextTargetIds.splice(nextIndex, 0, card.id);
        await this.repository.moveCardToColumn(
          board.id,
          card.id,
          targetColumn.id,
          nextIndex,
          now,
          sql,
        );
        await this.repository.reindexColumnCards(
          board.id,
          sourceColumnId,
          nextSourceIds,
          now,
          sql,
        );
        await this.repository.reindexColumnCards(
          board.id,
          targetColumn.id,
          nextTargetIds,
          now,
          sql,
        );
        return [
          ...toPositions(sourceColumnId, nextSourceIds),
          ...toPositions(targetColumn.id, nextTargetIds),
        ];
      }
    });
  }

  async deleteCard(
    idUser: string,
    cardId: string,
  ): Promise<KanbanCardPositionDTO[]> {
    const board = await this.ensureDefaultBoard(idUser);
    return this.database.transaction(async (sql) => {
      await this.repository.lockBoard(board.id, sql);
      const card = await this.repository.getCard(board.id, cardId, sql);
      if (!card) throw new NotFoundException("Kanban card not found");
      await this.repository.deleteCard(board.id, cardId, sql);
      const remaining = await this.repository.listColumnCardIds(
        board.id,
        card.idColumn,
        sql,
      );
      await this.repository.reindexColumnCards(
        board.id,
        card.idColumn,
        remaining,
        new Date(),
        sql,
      );
      return toPositions(card.idColumn, remaining);
    });
  }

  private async ensureDefaultBoard(
    idUser: string,
    locale: KanbanDefaultLocale = "en",
  ): Promise<KanbanBoard> {
    const existing = await this.repository.findDefaultBoardByUser(idUser);
    if (existing) return existing;
    return this.database.transaction(async (sql) => {
      const board = new KanbanBoard({ idUser, isDefault: true });
      const isCreated = await this.repository.insertBoardIfNoDefault(
        board,
        sql,
      );
      if (isCreated) {
        const names = DEFAULT_KANBAN_COLUMN_NAMES_BY_LOCALE[locale];
        const defaultColumns = names.map(
          (name, position) =>
            new KanbanColumn({
              idBoard: board.id,
              name,
              position,
            }),
        );
        await this.repository.createColumns(defaultColumns, sql);
        return board;
      }
      const concurrent = await this.repository.findDefaultBoardByUser(
        idUser,
        sql,
      );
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
    const boardTags = await this.repository.listTags(idBoard, sql);
    const orderedTagIds = boardTags
      .map((tag) => tag.id)
      .filter((id) => uniqueTagIds.includes(id));
    if (orderedTagIds.length !== uniqueTagIds.length) {
      throw new ValidationException(
        "One or more tags do not belong to this board",
      );
    }
    return orderedTagIds;
  }
}

function toPositions(
  columnId: string,
  orderedCardIds: string[],
): KanbanCardPositionDTO[] {
  return orderedCardIds.map((id, position) => ({ id, columnId, position }));
}
