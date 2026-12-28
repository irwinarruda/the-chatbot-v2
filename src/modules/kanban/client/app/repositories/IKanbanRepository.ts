import type {
  CreateKanbanCardRequestDTO,
  CreateKanbanColumnRequestDTO,
  CreateKanbanTagRequestDTO,
  KanbanBoardResponseDTO,
  KanbanCardItemResponseDTO,
  KanbanCardPositionResponseDTO,
  KanbanColumnResponseDTO,
  KanbanTagResponseDTO,
  MoveKanbanCardRequestDTO,
  ReorderKanbanColumnsRequestDTO,
  UpdateKanbanCardRequestDTO,
  UpdateKanbanColumnRequestDTO,
  UpdateKanbanTagRequestDTO,
} from "~/modules/kanban/contracts/http/kanban";

export interface IKanbanRepository {
  getBoard(): Promise<KanbanBoardResponseDTO>;
  createColumn(
    dto: CreateKanbanColumnRequestDTO,
  ): Promise<KanbanColumnResponseDTO>;
  renameColumn(
    columnId: string,
    dto: UpdateKanbanColumnRequestDTO,
  ): Promise<KanbanColumnResponseDTO>;
  reorderColumns(
    dto: ReorderKanbanColumnsRequestDTO,
  ): Promise<KanbanColumnResponseDTO[]>;
  deleteColumn(columnId: string): Promise<KanbanColumnResponseDTO[]>;
  createTag(dto: CreateKanbanTagRequestDTO): Promise<KanbanTagResponseDTO>;
  updateTag(
    tagId: string,
    dto: UpdateKanbanTagRequestDTO,
  ): Promise<KanbanTagResponseDTO>;
  deleteTag(tagId: string): Promise<void>;
  createCard(
    dto: CreateKanbanCardRequestDTO,
  ): Promise<KanbanCardItemResponseDTO>;
  updateCard(
    cardId: string,
    dto: UpdateKanbanCardRequestDTO,
  ): Promise<KanbanCardItemResponseDTO>;
  moveCard(
    cardId: string,
    dto: MoveKanbanCardRequestDTO,
  ): Promise<KanbanCardPositionResponseDTO[]>;
  deleteCard(cardId: string): Promise<KanbanCardPositionResponseDTO[]>;
}
