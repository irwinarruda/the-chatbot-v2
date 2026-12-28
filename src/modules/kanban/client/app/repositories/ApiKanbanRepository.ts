import type { ApiClient } from "~/client/shared/app/gateways/ApiClient";
import type { IKanbanRepository } from "~/modules/kanban/client/app/repositories/IKanbanRepository";
import type {
  CreateKanbanCardRequestDTO,
  CreateKanbanColumnRequestDTO,
  CreateKanbanTagRequestDTO,
  MoveKanbanCardRequestDTO,
  ReorderKanbanColumnsRequestDTO,
  UpdateKanbanCardRequestDTO,
  UpdateKanbanColumnRequestDTO,
  UpdateKanbanTagRequestDTO,
} from "~/modules/kanban/contracts/http/kanban";
import { kanbanEndpoints } from "~/modules/kanban/contracts/http/kanban-endpoints";

export class ApiKanbanRepository implements IKanbanRepository {
  constructor(private readonly client: ApiClient) {}

  async getBoard() {
    const { board } = await this.client.call(kanbanEndpoints.getBoard, {});
    return board;
  }

  async createColumn(body: CreateKanbanColumnRequestDTO) {
    const { column } = await this.client.call(kanbanEndpoints.createColumn, {
      body,
    });
    return column;
  }

  async renameColumn(columnId: string, body: UpdateKanbanColumnRequestDTO) {
    const { column } = await this.client.call(kanbanEndpoints.renameColumn, {
      params: { columnId },
      body,
    });
    return column;
  }

  async reorderColumns(body: ReorderKanbanColumnsRequestDTO) {
    const { columns } = await this.client.call(kanbanEndpoints.reorderColumns, {
      body,
    });
    return columns;
  }

  async deleteColumn(columnId: string) {
    const { columns } = await this.client.call(kanbanEndpoints.deleteColumn, {
      params: { columnId },
    });
    return columns;
  }

  async createTag(body: CreateKanbanTagRequestDTO) {
    const { tag } = await this.client.call(kanbanEndpoints.createTag, { body });
    return tag;
  }

  async updateTag(tagId: string, body: UpdateKanbanTagRequestDTO) {
    const { tag } = await this.client.call(kanbanEndpoints.updateTag, {
      params: { tagId },
      body,
    });
    return tag;
  }

  async deleteTag(tagId: string) {
    await this.client.call(kanbanEndpoints.deleteTag, { params: { tagId } });
  }

  async createCard(body: CreateKanbanCardRequestDTO) {
    return this.client.call(kanbanEndpoints.createCard, { body });
  }

  async updateCard(cardId: string, body: UpdateKanbanCardRequestDTO) {
    return this.client.call(kanbanEndpoints.updateCard, {
      params: { cardId },
      body,
    });
  }

  async moveCard(cardId: string, body: MoveKanbanCardRequestDTO) {
    const { positions } = await this.client.call(kanbanEndpoints.moveCard, {
      params: { cardId },
      body,
    });
    return positions;
  }

  async deleteCard(cardId: string) {
    const { positions } = await this.client.call(kanbanEndpoints.deleteCard, {
      params: { cardId },
    });
    return positions;
  }
}
