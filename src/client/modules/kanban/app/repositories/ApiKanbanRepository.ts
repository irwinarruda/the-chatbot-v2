import type { KanbanRepository } from "~/client/modules/kanban/app/repositories/KanbanRepository";
import { apiClient } from "~/client/shared/app/gateways/ApiClient";
import {
  type CreateKanbanCardRequestDTO,
  type CreateKanbanColumnRequestDTO,
  type CreateKanbanTagRequestDTO,
  KanbanBoardItemResponseDTO,
  type KanbanBoardResponseDTO,
  KanbanCardItemResponseDTO,
  type KanbanCardPositionResponseDTO,
  KanbanCardPositionsResponseDTO,
  KanbanColumnItemResponseDTO,
  type KanbanColumnResponseDTO,
  KanbanColumnsResponseDTO,
  KanbanTagItemResponseDTO,
  type KanbanTagResponseDTO,
  type MoveKanbanCardRequestDTO,
  type ReorderKanbanColumnsRequestDTO,
  type UpdateKanbanCardRequestDTO,
  type UpdateKanbanColumnRequestDTO,
  type UpdateKanbanTagRequestDTO,
} from "~/contracts/http/kanban/kanban";

export const apiKanbanRepository: KanbanRepository = {
  async getBoard(): Promise<KanbanBoardResponseDTO> {
    const response = await apiClient.request("/api/v1/web/kanban");
    return KanbanBoardItemResponseDTO.parse(await response.json()).board;
  },

  async createColumn(
    dto: CreateKanbanColumnRequestDTO,
  ): Promise<KanbanColumnResponseDTO> {
    const response = await apiClient.request("/api/v1/web/kanban/columns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dto),
    });
    return KanbanColumnItemResponseDTO.parse(await response.json()).column;
  },

  async renameColumn(
    columnId: string,
    dto: UpdateKanbanColumnRequestDTO,
  ): Promise<KanbanColumnResponseDTO> {
    const response = await apiClient.request(
      `/api/v1/web/kanban/columns/${columnId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dto),
      },
    );
    return KanbanColumnItemResponseDTO.parse(await response.json()).column;
  },

  async reorderColumns(
    dto: ReorderKanbanColumnsRequestDTO,
  ): Promise<KanbanColumnResponseDTO[]> {
    const response = await apiClient.request(
      "/api/v1/web/kanban/columns/reorder",
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dto),
      },
    );
    return KanbanColumnsResponseDTO.parse(await response.json()).columns;
  },

  async deleteColumn(columnId: string): Promise<KanbanColumnResponseDTO[]> {
    const response = await apiClient.request(
      `/api/v1/web/kanban/columns/${columnId}`,
      {
        method: "DELETE",
      },
    );
    return KanbanColumnsResponseDTO.parse(await response.json()).columns;
  },

  async createTag(
    dto: CreateKanbanTagRequestDTO,
  ): Promise<KanbanTagResponseDTO> {
    const response = await apiClient.request("/api/v1/web/kanban/tags", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dto),
    });
    return KanbanTagItemResponseDTO.parse(await response.json()).tag;
  },

  async updateTag(
    tagId: string,
    dto: UpdateKanbanTagRequestDTO,
  ): Promise<KanbanTagResponseDTO> {
    const response = await apiClient.request(
      `/api/v1/web/kanban/tags/${tagId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dto),
      },
    );
    return KanbanTagItemResponseDTO.parse(await response.json()).tag;
  },

  async deleteTag(tagId: string): Promise<void> {
    await apiClient.request(`/api/v1/web/kanban/tags/${tagId}`, {
      method: "DELETE",
    });
  },

  async createCard(
    dto: CreateKanbanCardRequestDTO,
  ): Promise<KanbanCardItemResponseDTO> {
    const response = await apiClient.request("/api/v1/web/kanban/cards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dto),
    });
    return KanbanCardItemResponseDTO.parse(await response.json());
  },

  async updateCard(
    cardId: string,
    dto: UpdateKanbanCardRequestDTO,
  ): Promise<KanbanCardItemResponseDTO> {
    const response = await apiClient.request(
      `/api/v1/web/kanban/cards/${cardId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dto),
      },
    );
    return KanbanCardItemResponseDTO.parse(await response.json());
  },

  async moveCard(
    cardId: string,
    dto: MoveKanbanCardRequestDTO,
  ): Promise<KanbanCardPositionResponseDTO[]> {
    const response = await apiClient.request(
      `/api/v1/web/kanban/cards/${cardId}/move`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dto),
      },
    );
    return KanbanCardPositionsResponseDTO.parse(await response.json())
      .positions;
  },

  async deleteCard(cardId: string): Promise<KanbanCardPositionResponseDTO[]> {
    const response = await apiClient.request(
      `/api/v1/web/kanban/cards/${cardId}`,
      {
        method: "DELETE",
      },
    );
    return KanbanCardPositionsResponseDTO.parse(await response.json())
      .positions;
  },
};
