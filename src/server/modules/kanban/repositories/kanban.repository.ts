import { KanbanBoard } from "~/domain/kanban/kanban-board";
import { KanbanCard } from "~/domain/kanban/kanban-card";
import { KanbanColumn } from "~/domain/kanban/kanban-column";
import { KanbanTag } from "~/domain/kanban/kanban-tag";
import type { KanbanTagColor } from "~/domain/kanban/kanban-tag-color";
import type {
  DatabaseGateway,
  DatabaseGatewaySql,
} from "~/server/shared/database/database";

export interface KanbanBoardContents {
  columns: KanbanColumn[];
  tags: KanbanTag[];
  cards: KanbanCard[];
}

export class KanbanRepository {
  constructor(private readonly database: DatabaseGateway) {}

  async findDefaultBoardByUser(
    idUser: string,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<KanbanBoard | undefined> {
    const rows = await sql<DbKanbanBoard[]>`
      SELECT *
      FROM kanban_boards
      WHERE id_user = ${idUser}
      ORDER BY is_default DESC, created_at ASC, id ASC
      LIMIT 1
    `;
    return rows.map(toKanbanBoard)[0];
  }

  async lockBoard(
    idBoard: string,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<void> {
    await sql`
      SELECT id
      FROM kanban_boards
      WHERE id = ${idBoard}
      FOR UPDATE
    `;
  }

  async getBoardContents(idBoard: string): Promise<KanbanBoardContents> {
    return this.database.transaction(async (sql) => {
      await sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`;
      const columns = await this.listColumns(idBoard, sql);
      const tags = await this.listTags(idBoard, sql);
      const cards = await this.listCards(idBoard, sql);
      return { columns, tags, cards };
    });
  }

  async insertBoardIfNoDefault(
    board: KanbanBoard,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<boolean> {
    const rows = await sql<{ id: string }[]>`
      INSERT INTO kanban_boards (
        id,
        id_user,
        name,
        is_default,
        created_at,
        updated_at
      )
      VALUES (
        ${board.id},
        ${board.idUser},
        ${board.name},
        ${board.isDefault},
        ${board.createdAt},
        ${board.updatedAt}
      )
      ON CONFLICT (id_user) WHERE is_default = TRUE DO NOTHING
      RETURNING id
    `;
    return rows.length > 0;
  }

  async listColumns(
    idBoard: string,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<KanbanColumn[]> {
    const rows = await sql<DbKanbanColumn[]>`
      SELECT *
      FROM kanban_columns
      WHERE id_board = ${idBoard}
      ORDER BY position ASC, created_at ASC, id ASC
    `;
    return rows.map(toKanbanColumn);
  }

  async getColumn(
    idBoard: string,
    idColumn: string,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<KanbanColumn | undefined> {
    const rows = await sql<DbKanbanColumn[]>`
      SELECT *
      FROM kanban_columns
      WHERE id_board = ${idBoard}
        AND id = ${idColumn}
    `;
    return rows.map(toKanbanColumn)[0];
  }

  async createColumn(
    column: KanbanColumn,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<void> {
    await sql`
      INSERT INTO kanban_columns (
        id,
        id_board,
        name,
        position,
        created_at,
        updated_at
      )
      VALUES (
        ${column.id},
        ${column.idBoard},
        ${column.name},
        ${column.position},
        ${column.createdAt},
        ${column.updatedAt}
      )
    `;
  }

  async createColumns(
    columns: KanbanColumn[],
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<void> {
    if (columns.length === 0) return;
    await sql`
      INSERT INTO kanban_columns (
        id,
        id_board,
        name,
        position,
        created_at,
        updated_at
      )
      SELECT *
      FROM unnest(
        ${columns.map((column) => column.id)}::uuid[],
        ${columns.map((column) => column.idBoard)}::uuid[],
        ${columns.map((column) => column.name)}::varchar[],
        ${columns.map((column) => column.position)}::integer[],
        ${columns.map((column) => column.createdAt)}::timestamptz[],
        ${columns.map((column) => column.updatedAt)}::timestamptz[]
      )
    `;
  }

  async saveColumn(
    column: KanbanColumn,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<void> {
    await sql`
      UPDATE kanban_columns SET
        name = ${column.name},
        position = ${column.position},
        updated_at = ${column.updatedAt}
      WHERE id = ${column.id}
        AND id_board = ${column.idBoard}
    `;
  }

  async updateColumnPositions(
    idBoard: string,
    orderedIds: string[],
    updatedAt: Date,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<void> {
    if (orderedIds.length === 0) return;
    await sql`
      UPDATE kanban_columns AS col SET
        position = (u.ord - 1)::integer,
        updated_at = ${updatedAt}
      FROM unnest(${orderedIds}::uuid[]) WITH ORDINALITY AS u(id, ord)
      WHERE col.id = u.id
        AND col.id_board = ${idBoard}
    `;
  }

  async deleteColumn(
    idBoard: string,
    idColumn: string,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<boolean> {
    const result = await sql`
      DELETE FROM kanban_columns
      WHERE id_board = ${idBoard}
        AND id = ${idColumn}
    `;
    return result.count > 0;
  }

  async listTags(
    idBoard: string,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<KanbanTag[]> {
    const rows = await sql<DbKanbanTag[]>`
      SELECT *
      FROM kanban_tags
      WHERE id_board = ${idBoard}
      ORDER BY lower(name) ASC, created_at ASC, id ASC
    `;
    return rows.map(toKanbanTag);
  }

  async getTag(
    idBoard: string,
    idTag: string,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<KanbanTag | undefined> {
    const rows = await sql<DbKanbanTag[]>`
      SELECT *
      FROM kanban_tags
      WHERE id_board = ${idBoard}
        AND id = ${idTag}
    `;
    return rows.map(toKanbanTag)[0];
  }

  async findTagByLowerName(
    idBoard: string,
    name: string,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<KanbanTag | undefined> {
    const rows = await sql<DbKanbanTag[]>`
      SELECT *
      FROM kanban_tags
      WHERE id_board = ${idBoard}
        AND lower(name) = lower(${name})
      LIMIT 1
    `;
    return rows.map(toKanbanTag)[0];
  }

  async createTag(
    tag: KanbanTag,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<boolean> {
    const rows = await sql<{ id: string }[]>`
      INSERT INTO kanban_tags (
        id,
        id_board,
        name,
        color,
        created_at,
        updated_at
      )
      VALUES (
        ${tag.id},
        ${tag.idBoard},
        ${tag.name},
        ${tag.color},
        ${tag.createdAt},
        ${tag.updatedAt}
      )
      ON CONFLICT (id_board, lower(name)) DO NOTHING
      RETURNING id
    `;
    return rows.length > 0;
  }

  async saveTag(
    tag: KanbanTag,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<void> {
    await sql`
      UPDATE kanban_tags SET
        name = ${tag.name},
        color = ${tag.color},
        updated_at = ${tag.updatedAt}
      WHERE id = ${tag.id}
        AND id_board = ${tag.idBoard}
    `;
  }

  async deleteTag(
    idBoard: string,
    idTag: string,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<boolean> {
    const result = await sql`
      DELETE FROM kanban_tags
      WHERE id_board = ${idBoard}
        AND id = ${idTag}
    `;
    return result.count > 0;
  }

  async listCards(
    idBoard: string,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<KanbanCard[]> {
    const rows = await sql<DbKanbanCard[]>`
      SELECT
        c.*,
        COALESCE(
          array_agg(ct.id_tag ORDER BY lower(t.name) ASC, ct.id_tag ASC)
          FILTER (WHERE ct.id_tag IS NOT NULL),
          ARRAY[]::uuid[]
        ) AS tag_ids
      FROM kanban_cards c
      LEFT JOIN kanban_card_tags ct ON ct.id_card = c.id
      LEFT JOIN kanban_tags t ON t.id = ct.id_tag
      WHERE c.id_board = ${idBoard}
      GROUP BY c.id
      ORDER BY c.id_column ASC, c.position ASC, c.created_at ASC, c.id ASC
    `;
    return rows.map(toKanbanCard);
  }

  async listColumnCards(
    idBoard: string,
    idColumn: string,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<KanbanCard[]> {
    const rows = await sql<DbKanbanCard[]>`
      SELECT
        c.*,
        COALESCE(
          array_agg(ct.id_tag ORDER BY lower(t.name) ASC, ct.id_tag ASC)
          FILTER (WHERE ct.id_tag IS NOT NULL),
          ARRAY[]::uuid[]
        ) AS tag_ids
      FROM kanban_cards c
      LEFT JOIN kanban_card_tags ct ON ct.id_card = c.id
      LEFT JOIN kanban_tags t ON t.id = ct.id_tag
      WHERE c.id_board = ${idBoard}
        AND c.id_column = ${idColumn}
      GROUP BY c.id
      ORDER BY c.position ASC, c.created_at ASC, c.id ASC
    `;
    return rows.map(toKanbanCard);
  }

  async getCard(
    idBoard: string,
    idCard: string,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<KanbanCard | undefined> {
    const rows = await sql<DbKanbanCard[]>`
      SELECT
        c.*,
        COALESCE(
          array_agg(ct.id_tag ORDER BY lower(t.name) ASC, ct.id_tag ASC)
          FILTER (WHERE ct.id_tag IS NOT NULL),
          ARRAY[]::uuid[]
        ) AS tag_ids
      FROM kanban_cards c
      LEFT JOIN kanban_card_tags ct ON ct.id_card = c.id
      LEFT JOIN kanban_tags t ON t.id = ct.id_tag
      WHERE c.id_board = ${idBoard}
        AND c.id = ${idCard}
      GROUP BY c.id
    `;
    return rows.map(toKanbanCard)[0];
  }

  async createCard(
    card: KanbanCard,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<void> {
    await sql`
      INSERT INTO kanban_cards (
        id,
        id_board,
        id_column,
        title,
        description,
        due_date,
        position,
        created_at,
        updated_at
      )
      VALUES (
        ${card.id},
        ${card.idBoard},
        ${card.idColumn},
        ${card.title},
        ${card.description},
        ${card.dueDate ?? null},
        ${card.position},
        ${card.createdAt},
        ${card.updatedAt}
      )
    `;
  }

  async saveCard(
    card: KanbanCard,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<void> {
    await sql`
      UPDATE kanban_cards SET
        id_column = ${card.idColumn},
        title = ${card.title},
        description = ${card.description},
        due_date = ${card.dueDate ?? null},
        position = ${card.position},
        updated_at = ${card.updatedAt}
      WHERE id = ${card.id}
        AND id_board = ${card.idBoard}
    `;
  }

  async replaceCardTags(
    idCard: string,
    tagIds: string[],
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<void> {
    await sql`
      DELETE FROM kanban_card_tags
      WHERE id_card = ${idCard}
    `;
    if (tagIds.length === 0) return;
    await sql`
      INSERT INTO kanban_card_tags (id_card, id_tag)
      SELECT ${idCard}::uuid, tag_id
      FROM unnest(${tagIds}::uuid[]) AS tag_id
      ON CONFLICT DO NOTHING
    `;
  }

  async moveCardToColumn(
    idBoard: string,
    idCard: string,
    idColumn: string,
    position: number,
    updatedAt: Date,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<void> {
    await sql`
      UPDATE kanban_cards SET
        id_column = ${idColumn},
        position = ${position},
        updated_at = ${updatedAt}
      WHERE id = ${idCard}
        AND id_board = ${idBoard}
    `;
  }

  async reindexColumnCards(
    idBoard: string,
    idColumn: string,
    orderedCardIds: string[],
    updatedAt: Date,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<void> {
    if (orderedCardIds.length === 0) return;
    await sql`
      UPDATE kanban_cards AS card SET
        position = (u.ord - 1)::integer,
        updated_at = ${updatedAt}
      FROM unnest(${orderedCardIds}::uuid[]) WITH ORDINALITY AS u(id, ord)
      WHERE card.id = u.id
        AND card.id_board = ${idBoard}
        AND card.id_column = ${idColumn}
    `;
  }

  async deleteCard(
    idBoard: string,
    idCard: string,
    sql: DatabaseGatewaySql = this.database.sql,
  ): Promise<boolean> {
    const result = await sql`
      DELETE FROM kanban_cards
      WHERE id_board = ${idBoard}
        AND id = ${idCard}
    `;
    return result.count > 0;
  }
}

function toKanbanBoard(row: DbKanbanBoard): KanbanBoard {
  return KanbanBoard.restore({
    id: row.id,
    idUser: row.id_user,
    name: row.name,
    isDefault: row.is_default,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

function toKanbanColumn(row: DbKanbanColumn): KanbanColumn {
  return KanbanColumn.restore({
    id: row.id,
    idBoard: row.id_board,
    name: row.name,
    position: row.position,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

function toKanbanTag(row: DbKanbanTag): KanbanTag {
  return KanbanTag.restore({
    id: row.id,
    idBoard: row.id_board,
    name: row.name,
    color: row.color,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

function toKanbanCard(row: DbKanbanCard): KanbanCard {
  return KanbanCard.restore({
    id: row.id,
    idBoard: row.id_board,
    idColumn: row.id_column,
    title: row.title,
    description: row.description,
    dueDate: row.due_date ?? undefined,
    position: row.position,
    tagIds: row.tag_ids ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

interface DbKanbanBoard {
  id: string;
  id_user: string;
  name: string;
  is_default: boolean;
  created_at: Date;
  updated_at: Date;
}

interface DbKanbanColumn {
  id: string;
  id_board: string;
  name: string;
  position: number;
  created_at: Date;
  updated_at: Date;
}

interface DbKanbanTag {
  id: string;
  id_board: string;
  name: string;
  color: KanbanTagColor;
  created_at: Date;
  updated_at: Date;
}

interface DbKanbanCard {
  id: string;
  id_board: string;
  id_column: string;
  title: string;
  description: string;
  due_date: Date | null;
  position: number;
  tag_ids: string[] | null;
  created_at: Date;
  updated_at: Date;
}
