import {
  toKanbanBoardResponse,
  toKanbanCardResponse,
  toKanbanColumnResponse,
  toKanbanTagResponse,
} from "~/contracts/http/kanban/kanban-mapper";
import { CreateKanbanCardToolDTO } from "~/contracts/tools/kanban/create-kanban-card";
import { CreateKanbanColumnToolDTO } from "~/contracts/tools/kanban/create-kanban-column";
import { CreateKanbanTagToolDTO } from "~/contracts/tools/kanban/create-kanban-tag";
import { DeleteKanbanCardToolDTO } from "~/contracts/tools/kanban/delete-kanban-card";
import { DeleteKanbanColumnToolDTO } from "~/contracts/tools/kanban/delete-kanban-column";
import { DeleteKanbanTagToolDTO } from "~/contracts/tools/kanban/delete-kanban-tag";
import { GetKanbanBoardToolDTO } from "~/contracts/tools/kanban/get-kanban-board";
import { MoveKanbanCardToolDTO } from "~/contracts/tools/kanban/move-kanban-card";
import { RenameKanbanColumnToolDTO } from "~/contracts/tools/kanban/rename-kanban-column";
import { ReorderKanbanColumnsToolDTO } from "~/contracts/tools/kanban/reorder-kanban-columns";
import { UpdateKanbanCardToolDTO } from "~/contracts/tools/kanban/update-kanban-card";
import { UpdateKanbanTagToolDTO } from "~/contracts/tools/kanban/update-kanban-tag";
import { ToolRisk, ToolTopic } from "~/domain/chat/tool-exposure";
import {
  parseToolDate,
  type RegisteredTool,
  requireToolUser,
} from "~/server/modules/chat/services/tool-executor.service";
import type { AuthService } from "~/server/modules/identity/services/auth.service";
import type { KanbanService } from "~/server/modules/kanban/services/kanban.service";

export function createKanbanTools(
  auth: AuthService,
  kanbanService: KanbanService,
): RegisteredTool[] {
  return [
    {
      name: "get_kanban_board",
      description: [
        "Read the user's whole Kanban board: columns from left to right, tags (the labels of a card) and cards with their Markdown description.",
        "Use this first to find the exact IDs every other Kanban operation needs.",
        "Each card points to its column with columnId and to its tags with tagIds. position 0 is the first column or the top card.",
        "Returns { board: { id, name, columns, tags, cards } }.",
      ].join("\n"),
      inputSchema: GetKanbanBoardToolDTO,
      mutating: false,
      external: {
        topic: ToolTopic.Kanban,
        risk: ToolRisk.Read,
        isExternalOnly: true,
      },
      run: async (args, context) => {
        GetKanbanBoardToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
        const snapshot = await kanbanService.getBoard(user.id);
        return { board: toKanbanBoardResponse(snapshot) };
      },
    },
    {
      name: "create_kanban_card",
      description: [
        "Create one card in a column of the Kanban board, optionally with tags (labels) and a due date.",
        "Tags must already exist: reuse one from get_kanban_board, or call create_kanban_tag first.",
        "Returns { message, card }.",
      ].join("\n"),
      inputSchema: CreateKanbanCardToolDTO,
      mutating: true,
      external: {
        topic: ToolTopic.Kanban,
        risk: ToolRisk.Write,
        isExternalOnly: true,
      },
      run: async (args, context) => {
        const input = CreateKanbanCardToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
        const { card } = await kanbanService.createCard({
          idUser: user.id,
          columnId: input.column_id,
          title: input.title,
          description: input.description,
          dueDate: parseToolDate(input.due_date),
          tagIds: input.tag_ids,
          placement: input.placement,
        });
        return { message: "Card created", card: toKanbanCardResponse(card) };
      },
    },
    {
      name: "update_kanban_card",
      description: [
        "Change one card: its title, description, due date or tags. Send only the fields that change.",
        "description and tag_ids replace everything, so read the board first and include what must stay.",
        "Use move_kanban_card to change its column or position.",
        "Returns { message, card }.",
      ].join("\n"),
      inputSchema: UpdateKanbanCardToolDTO,
      mutating: true,
      external: {
        topic: ToolTopic.Kanban,
        risk: ToolRisk.Write,
        isExternalOnly: true,
      },
      run: async (args, context) => {
        const input = UpdateKanbanCardToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
        const { card } = await kanbanService.updateCard({
          idUser: user.id,
          id: input.card_id,
          title: input.title,
          description: input.description,
          dueDate: input.clear_due_date ? null : parseToolDate(input.due_date),
          tagIds: input.tag_ids,
        });
        return { message: "Card updated", card: toKanbanCardResponse(card) };
      },
    },
    {
      name: "move_kanban_card",
      description: [
        "Move one card to another column, or to another position in its own column. The other cards make room for it.",
        "Returns { message, card: { id, columnId, position } } with the final position.",
      ].join("\n"),
      inputSchema: MoveKanbanCardToolDTO,
      mutating: true,
      external: {
        topic: ToolTopic.Kanban,
        risk: ToolRisk.Write,
        isExternalOnly: true,
      },
      run: async (args, context) => {
        const input = MoveKanbanCardToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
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
      },
    },
    {
      name: "delete_kanban_card",
      description: "Permanently delete one card. Returns { message }.",
      inputSchema: DeleteKanbanCardToolDTO,
      mutating: true,
      external: {
        topic: ToolTopic.Kanban,
        risk: ToolRisk.Destructive,
        isExternalOnly: true,
      },
      run: async (args, context) => {
        const input = DeleteKanbanCardToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
        await kanbanService.deleteCard(user.id, input.card_id);
        return { message: "Card deleted" };
      },
    },
    {
      name: "create_kanban_column",
      description:
        "Create one column at the right end of the board. Returns { message, column }.",
      inputSchema: CreateKanbanColumnToolDTO,
      mutating: true,
      external: {
        topic: ToolTopic.Kanban,
        risk: ToolRisk.Write,
        isExternalOnly: true,
      },
      run: async (args, context) => {
        const input = CreateKanbanColumnToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
        const column = await kanbanService.createColumn(user.id, input.name);
        return {
          message: "Column created",
          column: toKanbanColumnResponse(column),
        };
      },
    },
    {
      name: "rename_kanban_column",
      description: "Rename one column. Returns { message, column }.",
      inputSchema: RenameKanbanColumnToolDTO,
      mutating: true,
      external: {
        topic: ToolTopic.Kanban,
        risk: ToolRisk.Write,
        isExternalOnly: true,
      },
      run: async (args, context) => {
        const input = RenameKanbanColumnToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
        const column = await kanbanService.renameColumn(
          user.id,
          input.column_id,
          input.name,
        );
        return {
          message: "Column renamed",
          column: toKanbanColumnResponse(column),
        };
      },
    },
    {
      name: "reorder_kanban_columns",
      description:
        "Change the order of the columns by sending every column ID in the new order. Returns { message, columns }.",
      inputSchema: ReorderKanbanColumnsToolDTO,
      mutating: true,
      external: {
        topic: ToolTopic.Kanban,
        risk: ToolRisk.Write,
        isExternalOnly: true,
      },
      run: async (args, context) => {
        const input = ReorderKanbanColumnsToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
        const columns = await kanbanService.reorderColumns(
          user.id,
          input.column_ids,
        );
        return {
          message: "Columns reordered",
          columns: columns.map(toKanbanColumnResponse),
        };
      },
    },
    {
      name: "delete_kanban_column",
      description: [
        "Permanently delete one column and every card in it.",
        "To keep the cards, move them to another column first. Tell the user how many cards will be lost before confirming.",
        "Returns { message, columns } with the columns that remain.",
      ].join("\n"),
      inputSchema: DeleteKanbanColumnToolDTO,
      mutating: true,
      external: {
        topic: ToolTopic.Kanban,
        risk: ToolRisk.Destructive,
        isExternalOnly: true,
      },
      run: async (args, context) => {
        const input = DeleteKanbanColumnToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
        const columns = await kanbanService.deleteColumn(
          user.id,
          input.column_id,
        );
        return {
          message: "Column deleted",
          columns: columns.map(toKanbanColumnResponse),
        };
      },
    },
    {
      name: "create_kanban_tag",
      description: [
        "Create one tag (a colored label) on the board, so cards can use it.",
        "Check get_kanban_board first: two tags cannot have the same name.",
        "Returns { message, tag }.",
      ].join("\n"),
      inputSchema: CreateKanbanTagToolDTO,
      mutating: true,
      external: {
        topic: ToolTopic.Kanban,
        risk: ToolRisk.Write,
        isExternalOnly: true,
      },
      run: async (args, context) => {
        const input = CreateKanbanTagToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
        const tag = await kanbanService.createTag({
          idUser: user.id,
          name: input.name,
          color: input.color,
        });
        return { message: "Tag created", tag: toKanbanTagResponse(tag) };
      },
    },
    {
      name: "update_kanban_tag",
      description:
        "Rename or recolor one tag on every card that uses it. Returns { message, tag }.",
      inputSchema: UpdateKanbanTagToolDTO,
      mutating: true,
      external: {
        topic: ToolTopic.Kanban,
        risk: ToolRisk.Write,
        isExternalOnly: true,
      },
      run: async (args, context) => {
        const input = UpdateKanbanTagToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
        const tag = await kanbanService.updateTag({
          idUser: user.id,
          id: input.tag_id,
          name: input.name,
          color: input.color,
        });
        return { message: "Tag updated", tag: toKanbanTagResponse(tag) };
      },
    },
    {
      name: "delete_kanban_tag",
      description:
        "Permanently delete one tag and remove it from every card. The cards stay. Returns { message }.",
      inputSchema: DeleteKanbanTagToolDTO,
      mutating: true,
      external: {
        topic: ToolTopic.Kanban,
        risk: ToolRisk.Destructive,
        isExternalOnly: true,
      },
      run: async (args, context) => {
        const input = DeleteKanbanTagToolDTO.parse(args);
        const user = await requireToolUser(auth, context);
        await kanbanService.deleteTag(user.id, input.tag_id);
        return { message: "Tag deleted" };
      },
    },
  ];
}
