import { z } from "zod";
import { defineEndpoint } from "~/shared/contracts/http/endpoint";
import {
  CreateKanbanCardRequestDTO,
  CreateKanbanColumnRequestDTO,
  CreateKanbanTagRequestDTO,
  KanbanBoardItemResponseDTO,
  KanbanCardItemResponseDTO,
  KanbanCardPositionsResponseDTO,
  KanbanColumnItemResponseDTO,
  KanbanColumnsResponseDTO,
  KanbanTagItemResponseDTO,
  MoveKanbanCardRequestDTO,
  ReorderKanbanColumnsRequestDTO,
  UpdateKanbanCardRequestDTO,
  UpdateKanbanColumnRequestDTO,
  UpdateKanbanTagRequestDTO,
} from "./kanban";

const columnParams = z.object({ columnId: z.uuid() });
const tagParams = z.object({ tagId: z.uuid() });
const cardParams = z.object({ cardId: z.uuid() });

export const kanbanEndpoints = {
  getBoard: defineEndpoint({
    method: "GET",
    path: "/api/v1/web/kanban",
    result: KanbanBoardItemResponseDTO,
  }),
  createColumn: defineEndpoint({
    method: "POST",
    path: "/api/v1/web/kanban/columns",
    body: CreateKanbanColumnRequestDTO,
    result: KanbanColumnItemResponseDTO,
  }),
  reorderColumns: defineEndpoint({
    method: "PATCH",
    path: "/api/v1/web/kanban/columns/reorder",
    body: ReorderKanbanColumnsRequestDTO,
    result: KanbanColumnsResponseDTO,
  }),
  renameColumn: defineEndpoint({
    method: "PATCH",
    path: "/api/v1/web/kanban/columns/$columnId",
    params: columnParams,
    body: UpdateKanbanColumnRequestDTO,
    result: KanbanColumnItemResponseDTO,
  }),
  deleteColumn: defineEndpoint({
    method: "DELETE",
    path: "/api/v1/web/kanban/columns/$columnId",
    params: columnParams,
    result: KanbanColumnsResponseDTO,
  }),
  createTag: defineEndpoint({
    method: "POST",
    path: "/api/v1/web/kanban/tags",
    body: CreateKanbanTagRequestDTO,
    result: KanbanTagItemResponseDTO,
  }),
  updateTag: defineEndpoint({
    method: "PATCH",
    path: "/api/v1/web/kanban/tags/$tagId",
    params: tagParams,
    body: UpdateKanbanTagRequestDTO,
    result: KanbanTagItemResponseDTO,
  }),
  deleteTag: defineEndpoint({
    method: "DELETE",
    path: "/api/v1/web/kanban/tags/$tagId",
    params: tagParams,
  }),
  createCard: defineEndpoint({
    method: "POST",
    path: "/api/v1/web/kanban/cards",
    body: CreateKanbanCardRequestDTO,
    result: KanbanCardItemResponseDTO,
  }),
  updateCard: defineEndpoint({
    method: "PATCH",
    path: "/api/v1/web/kanban/cards/$cardId",
    params: cardParams,
    body: UpdateKanbanCardRequestDTO,
    result: KanbanCardItemResponseDTO,
  }),
  moveCard: defineEndpoint({
    method: "PATCH",
    path: "/api/v1/web/kanban/cards/$cardId/move",
    params: cardParams,
    body: MoveKanbanCardRequestDTO,
    result: KanbanCardPositionsResponseDTO,
  }),
  deleteCard: defineEndpoint({
    method: "DELETE",
    path: "/api/v1/web/kanban/cards/$cardId",
    params: cardParams,
    result: KanbanCardPositionsResponseDTO,
  }),
};
