import { DemoNow, mockDb } from "~/client/mock/db";
import { NotFoundError } from "~/client/mock/NotFoundError";
import {
  applyKanbanCardMove,
  applyKanbanColumnReorder,
  getColumnCards,
} from "~/modules/kanban/client/app/entities/KanbanBoard";
import type { IKanbanRepository } from "~/modules/kanban/client/app/repositories/IKanbanRepository";
import type {
  CreateKanbanCardRequestDTO,
  CreateKanbanColumnRequestDTO,
  CreateKanbanTagRequestDTO,
  KanbanBoardResponseDTO,
  KanbanCardItemResponseDTO,
  KanbanCardPositionResponseDTO,
  KanbanCardResponseDTO,
  KanbanColumnResponseDTO,
  KanbanTagResponseDTO,
  MoveKanbanCardRequestDTO,
  ReorderKanbanColumnsRequestDTO,
  UpdateKanbanCardRequestDTO,
  UpdateKanbanColumnRequestDTO,
  UpdateKanbanTagRequestDTO,
} from "~/modules/kanban/contracts/http/kanban";
import { calendarDate } from "~/shared/domain/calendar-date";

export class TestKanbanRepository implements IKanbanRepository {
  async getBoard(): Promise<KanbanBoardResponseDTO> {
    return cloneBoard(mockDb.kanban);
  }

  async createColumn(
    dto: CreateKanbanColumnRequestDTO,
  ): Promise<KanbanColumnResponseDTO> {
    const column: KanbanColumnResponseDTO = {
      id: crypto.randomUUID(),
      name: dto.name,
      position: mockDb.kanban.columns.length,
      createdAt: DemoNow,
      updatedAt: DemoNow,
    };
    mockDb.kanban.columns.push(column);
    return { ...column };
  }

  async renameColumn(
    columnId: string,
    dto: UpdateKanbanColumnRequestDTO,
  ): Promise<KanbanColumnResponseDTO> {
    const column = mockDb.kanban.columns.find((item) => item.id === columnId);
    if (!column) throw new NotFoundError("Kanban column not found");
    column.name = dto.name;
    column.updatedAt = DemoNow;
    return { ...column };
  }

  async reorderColumns(
    dto: ReorderKanbanColumnsRequestDTO,
  ): Promise<KanbanColumnResponseDTO[]> {
    mockDb.kanban.columns = applyKanbanColumnReorder(
      mockDb.kanban.columns,
      dto.columnIds,
    );
    return mockDb.kanban.columns.map((column) => ({ ...column }));
  }

  async deleteColumn(columnId: string): Promise<KanbanColumnResponseDTO[]> {
    const hasColumn = mockDb.kanban.columns.some(
      (item) => item.id === columnId,
    );
    if (!hasColumn) throw new NotFoundError("Kanban column not found");
    mockDb.kanban.columns = mockDb.kanban.columns
      .filter((item) => item.id !== columnId)
      .map((item, index) => ({ ...item, position: index }));
    mockDb.kanban.cards = mockDb.kanban.cards.filter(
      (card) => card.columnId !== columnId,
    );
    return mockDb.kanban.columns.map((column) => ({ ...column }));
  }

  async createTag(
    dto: CreateKanbanTagRequestDTO,
  ): Promise<KanbanTagResponseDTO> {
    const tag: KanbanTagResponseDTO = {
      id: crypto.randomUUID(),
      name: dto.name,
      color: dto.color,
      createdAt: DemoNow,
      updatedAt: DemoNow,
    };
    mockDb.kanban.tags.push(tag);
    return { ...tag };
  }

  async updateTag(
    tagId: string,
    dto: UpdateKanbanTagRequestDTO,
  ): Promise<KanbanTagResponseDTO> {
    const tag = mockDb.kanban.tags.find((item) => item.id === tagId);
    if (!tag) throw new NotFoundError("Kanban tag not found");
    if (dto.name !== undefined) tag.name = dto.name;
    if (dto.color !== undefined) tag.color = dto.color;
    tag.updatedAt = DemoNow;
    return { ...tag };
  }

  async deleteTag(tagId: string): Promise<void> {
    const hasTag = mockDb.kanban.tags.some((item) => item.id === tagId);
    if (!hasTag) throw new NotFoundError("Kanban tag not found");
    mockDb.kanban.tags = mockDb.kanban.tags.filter((item) => item.id !== tagId);
    mockDb.kanban.cards = mockDb.kanban.cards.map((card) => ({
      ...card,
      tagIds: card.tagIds.filter((id) => id !== tagId),
    }));
  }

  async createCard(
    dto: CreateKanbanCardRequestDTO,
  ): Promise<KanbanCardItemResponseDTO> {
    const hasColumn = mockDb.kanban.columns.some(
      (column) => column.id === dto.columnId,
    );
    if (!hasColumn) throw new NotFoundError("Kanban column not found");
    const columnCards = getColumnCards(mockDb.kanban.cards, dto.columnId);
    const isTop = dto.placement === "top";
    const card: KanbanCardResponseDTO = {
      id: crypto.randomUUID(),
      columnId: dto.columnId,
      title: dto.title,
      description: dto.description ?? "",
      dueDate: calendarDate(dto.dueDate)?.toISOString(),
      position: isTop ? 0 : columnCards.length,
      tagIds: [...new Set(dto.tagIds ?? [])],
      createdAt: DemoNow,
      updatedAt: DemoNow,
    };
    if (isTop) {
      mockDb.kanban.cards = mockDb.kanban.cards.map((item) =>
        item.columnId === dto.columnId
          ? { ...item, position: item.position + 1 }
          : item,
      );
    }
    mockDb.kanban.cards.push(card);
    return {
      card: { ...card, tagIds: [...card.tagIds] },
      positions: toPositions(mockDb.kanban.cards),
    };
  }

  async updateCard(
    cardId: string,
    dto: UpdateKanbanCardRequestDTO,
  ): Promise<KanbanCardItemResponseDTO> {
    const card = mockDb.kanban.cards.find((item) => item.id === cardId);
    if (!card) throw new NotFoundError("Kanban card not found");
    if (dto.title !== undefined) card.title = dto.title;
    if (dto.description !== undefined) card.description = dto.description;
    if (dto.dueDate !== undefined) {
      card.dueDate = calendarDate(dto.dueDate ?? undefined)?.toISOString();
    }
    if (dto.tagIds !== undefined) card.tagIds = [...new Set(dto.tagIds)];
    if (dto.columnId !== undefined && dto.columnId !== card.columnId) {
      const targetLength = getColumnCards(
        mockDb.kanban.cards,
        dto.columnId,
      ).length;
      mockDb.kanban.cards = applyKanbanCardMove(
        mockDb.kanban.cards,
        cardId,
        dto.columnId,
        targetLength,
      );
    }
    const updated = mockDb.kanban.cards.find((item) => item.id === cardId);
    if (!updated) throw new NotFoundError("Kanban card not found");
    updated.updatedAt = DemoNow;
    return {
      card: { ...updated, tagIds: [...updated.tagIds] },
      positions: toPositions(mockDb.kanban.cards),
    };
  }

  async moveCard(
    cardId: string,
    dto: MoveKanbanCardRequestDTO,
  ): Promise<KanbanCardPositionResponseDTO[]> {
    const hasCard = mockDb.kanban.cards.some((item) => item.id === cardId);
    if (!hasCard) throw new NotFoundError("Kanban card not found");
    mockDb.kanban.cards = applyKanbanCardMove(
      mockDb.kanban.cards,
      cardId,
      dto.columnId,
      dto.position,
    );
    return toPositions(mockDb.kanban.cards);
  }

  async deleteCard(cardId: string): Promise<KanbanCardPositionResponseDTO[]> {
    const card = mockDb.kanban.cards.find((item) => item.id === cardId);
    if (!card) throw new NotFoundError("Kanban card not found");
    const columnId = card.columnId;
    const remaining = mockDb.kanban.cards.filter((item) => item.id !== cardId);
    const columnOrder = new Map(
      getColumnCards(remaining, columnId).map((item, index) => [
        item.id,
        index,
      ]),
    );
    mockDb.kanban.cards = remaining.map((item) => {
      const position = columnOrder.get(item.id);
      return position === undefined ? item : { ...item, position };
    });
    return toPositions(mockDb.kanban.cards);
  }
}

function toPositions(
  cards: KanbanCardResponseDTO[],
): KanbanCardPositionResponseDTO[] {
  return cards.map(({ id, columnId, position }) => ({
    id,
    columnId,
    position,
  }));
}

function cloneCards(cards: KanbanCardResponseDTO[]): KanbanCardResponseDTO[] {
  return cards.map((card) => ({ ...card, tagIds: [...card.tagIds] }));
}

function cloneBoard(board: KanbanBoardResponseDTO): KanbanBoardResponseDTO {
  return {
    ...board,
    columns: board.columns.map((column) => ({ ...column })),
    tags: board.tags.map((tag) => ({ ...tag })),
    cards: cloneCards(board.cards),
  };
}
