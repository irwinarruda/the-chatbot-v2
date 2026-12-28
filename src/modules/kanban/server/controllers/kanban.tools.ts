import type { ToolRouter } from "~/modules/chat/server/services/tool-router.service";
import {
  KanbanBoardResponseDTO,
  KanbanCardResponseDTO,
  KanbanColumnResponseDTO,
  KanbanTagResponseDTO,
} from "~/modules/kanban/contracts/http/kanban";
import { toKanbanBoardResponse } from "~/modules/kanban/contracts/http/kanban-mapper";
import { createKanbanCard } from "~/modules/kanban/contracts/tools/create-kanban-card";
import { createKanbanColumn } from "~/modules/kanban/contracts/tools/create-kanban-column";
import { createKanbanTag } from "~/modules/kanban/contracts/tools/create-kanban-tag";
import { deleteKanbanCard } from "~/modules/kanban/contracts/tools/delete-kanban-card";
import { deleteKanbanColumn } from "~/modules/kanban/contracts/tools/delete-kanban-column";
import { deleteKanbanTag } from "~/modules/kanban/contracts/tools/delete-kanban-tag";
import { getKanbanBoard } from "~/modules/kanban/contracts/tools/get-kanban-board";
import { moveKanbanCard } from "~/modules/kanban/contracts/tools/move-kanban-card";
import { renameKanbanColumn } from "~/modules/kanban/contracts/tools/rename-kanban-column";
import { reorderKanbanColumns } from "~/modules/kanban/contracts/tools/reorder-kanban-columns";
import { updateKanbanCard } from "~/modules/kanban/contracts/tools/update-kanban-card";
import { updateKanbanTag } from "~/modules/kanban/contracts/tools/update-kanban-tag";
import type { KanbanService } from "~/modules/kanban/server/services/kanban.service";
import { calendarDate } from "~/shared/domain/calendar-date";

export function registerKanbanTools(
  tools: ToolRouter,
  kanbanService: KanbanService,
) {
  tools.handleForUser(getKanbanBoard, async (_input, user) => {
    const snapshot = await kanbanService.getBoard(user.id);
    return {
      board: KanbanBoardResponseDTO.parse(toKanbanBoardResponse(snapshot)),
    };
  });
  tools.handleForUser(createKanbanCard, async (input, user) => {
    const { card } = await kanbanService.createCard({
      idUser: user.id,
      columnId: input.column_id,
      title: input.title,
      description: input.description,
      dueDate: calendarDate(input.due_date),
      tagIds: input.tag_ids,
      placement: input.placement,
    });
    return {
      message: "Card created",
      card: KanbanCardResponseDTO.parse(card.toJSON()),
    };
  });
  tools.handleForUser(updateKanbanCard, async (input, user) => {
    const { card } = await kanbanService.updateCard({
      idUser: user.id,
      id: input.card_id,
      title: input.title,
      description: input.description,
      dueDate: input.clear_due_date ? null : calendarDate(input.due_date),
      tagIds: input.tag_ids,
    });
    return {
      message: "Card updated",
      card: KanbanCardResponseDTO.parse(card.toJSON()),
    };
  });
  tools.handleForUser(moveKanbanCard, async (input, user) => {
    const positions = await kanbanService.moveCard({
      idUser: user.id,
      id: input.card_id,
      columnId: input.column_id,
      position: input.position,
    });
    return {
      message: "Card moved",
      card: positions.find((card) => card.id === input.card_id),
    };
  });
  tools.handleForUser(deleteKanbanCard, async (input, user) => {
    await kanbanService.deleteCard(user.id, input.card_id);
    return { message: "Card deleted" };
  });
  tools.handleForUser(createKanbanColumn, async (input, user) => {
    const column = await kanbanService.createColumn(user.id, input.name);
    return {
      message: "Column created",
      column: KanbanColumnResponseDTO.parse(column.toJSON()),
    };
  });
  tools.handleForUser(renameKanbanColumn, async (input, user) => {
    const column = await kanbanService.renameColumn(
      user.id,
      input.column_id,
      input.name,
    );
    return {
      message: "Column renamed",
      column: KanbanColumnResponseDTO.parse(column.toJSON()),
    };
  });
  tools.handleForUser(reorderKanbanColumns, async (input, user) => {
    const columns = await kanbanService.reorderColumns(
      user.id,
      input.column_ids,
    );
    return {
      message: "Columns reordered",
      columns: columns.map((column) =>
        KanbanColumnResponseDTO.parse(column.toJSON()),
      ),
    };
  });
  tools.handleForUser(deleteKanbanColumn, async (input, user) => {
    const columns = await kanbanService.deleteColumn(user.id, input.column_id);
    return {
      message: "Column deleted",
      columns: columns.map((column) =>
        KanbanColumnResponseDTO.parse(column.toJSON()),
      ),
    };
  });
  tools.handleForUser(createKanbanTag, async (input, user) => {
    const tag = await kanbanService.createTag({
      idUser: user.id,
      name: input.name,
      color: input.color,
    });
    return {
      message: "Tag created",
      tag: KanbanTagResponseDTO.parse(tag.toJSON()),
    };
  });
  tools.handleForUser(updateKanbanTag, async (input, user) => {
    const tag = await kanbanService.updateTag({
      idUser: user.id,
      id: input.tag_id,
      name: input.name,
      color: input.color,
    });
    return {
      message: "Tag updated",
      tag: KanbanTagResponseDTO.parse(tag.toJSON()),
    };
  });
  tools.handleForUser(deleteKanbanTag, async (input, user) => {
    await kanbanService.deleteTag(user.id, input.tag_id);
    return { message: "Tag deleted" };
  });
}
