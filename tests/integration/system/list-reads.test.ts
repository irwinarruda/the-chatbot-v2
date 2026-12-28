import { ArtifactVisibility } from "~/modules/artifacts/domain/artifact-visibility";
import { ArtifactRepository } from "~/modules/artifacts/server/repositories/artifact.repository";
import { MonthlyExpenseRepository } from "~/modules/cash-flow/server/repositories/monthly-expense.repository";
import { ChatRepository } from "~/modules/chat/server/repositories/chat.repository";
import { KanbanRepository } from "~/modules/kanban/server/repositories/kanban.repository";
import { KanbanService } from "~/modules/kanban/server/services/kanban.service";
import { NOTE_EXCERPT_LENGTH } from "~/modules/notes/domain/note";
import { NoteRepository } from "~/modules/notes/server/repositories/note.repository";
import { TodoRepository } from "~/modules/todos/server/repositories/todo.repository";
import { Database } from "~/server/shared/database/postgres.database";
import { orquestrator } from "~/tests/support/orchestrator";

const documentLength = 50_000;

describe("list reads", () => {
  let database: Database;
  let queries = 0;
  let characters = 0;

  beforeEach(async () => {
    await orquestrator.clearDatabase();
    database = new Database(orquestrator.config.database.connectionString, {
      max: 1,
      debug: () => {
        queries++;
      },
      transform: {
        row: {
          from: (row: unknown) => {
            characters += JSON.stringify(row).length;
            return row;
          },
        },
      },
    });
    await database.sql`SELECT 1`;
  });

  afterEach(async () => {
    await database.close();
  });

  async function measure(read: () => Promise<unknown>) {
    queries = 0;
    characters = 0;
    await read();
    return { queries, characters };
  }

  test("a list leaves the note texts and artifact documents in the database", async () => {
    const user = await orquestrator.createUser();
    const document = "x".repeat(documentLength);
    await orquestrator.noteService.createNote({
      idUser: user.id,
      name: "Long note",
      markdown: document,
    });
    await orquestrator.artifactService.publishArtifact(user.id, {
      title: "Long artifact",
      html: `<main>${document}</main>`,
      visibility: ArtifactVisibility.Private,
    });

    const notes = await measure(() =>
      new NoteRepository(database).list(user.id),
    );
    const artifacts = await measure(() =>
      new ArtifactRepository(database).list(user.id),
    );

    expect(notes.characters).toBeGreaterThan(NOTE_EXCERPT_LENGTH);
    expect(notes.characters).toBeLessThan(NOTE_EXCERPT_LENGTH + 500);
    expect(artifacts.characters).toBeGreaterThan(0);
    expect(artifacts.characters).toBeLessThan(500);
  });

  test("a list asks the database the same number of times however long it is", async () => {
    const user = await orquestrator.createUser();
    const month = "2026-12";
    const { columns } = await orquestrator.kanbanService.getBoard(user.id);
    const kanban = new KanbanService(
      database,
      new KanbanRepository(database),
      () => new Date(),
    );
    const lists = {
      notes: () => new NoteRepository(database).list(user.id),
      artifacts: () => new ArtifactRepository(database).list(user.id),
      todos: () => new TodoRepository(database).list(user.id, {}),
      bills: () => new MonthlyExpenseRepository(database).list(user.id, month),
      kanban: async () => (await kanban.getBoard(user.id)).cards,
    };
    const copyEveryItem = async (copies: number) => {
      const { sql } = orquestrator.database;
      await sql`
        INSERT INTO notes (id, id_user, name, markdown, created_at, updated_at)
        SELECT gen_random_uuid(), id_user, name || n, markdown, created_at, updated_at
        FROM notes CROSS JOIN generate_series(1, ${copies}::int) n
      `;
      await sql`
        INSERT INTO artifacts (id, id_user, title, visibility, source_html, rendered_html, renderer_version, created_at, updated_at)
        SELECT gen_random_uuid(), id_user, title || n, visibility, source_html, rendered_html, renderer_version, created_at, updated_at
        FROM artifacts CROSS JOIN generate_series(1, ${copies}::int) n
      `;
      await sql`
        INSERT INTO todos (id, id_user, name, status, created_at, updated_at)
        SELECT gen_random_uuid(), id_user, name || n, status, created_at, updated_at
        FROM todos CROSS JOIN generate_series(1, ${copies}::int) n
      `;
      await sql`
        WITH expense AS (
          INSERT INTO monthly_expenses (id, id_user, created_at, updated_at)
          SELECT gen_random_uuid(), id_user, created_at, updated_at
          FROM monthly_expenses CROSS JOIN generate_series(1, ${copies}::int)
          RETURNING id
        )
        INSERT INTO monthly_expense_versions (id_monthly_expense, month, name, created_at, updated_at)
        SELECT expense.id, month, name, created_at, updated_at
        FROM expense CROSS JOIN monthly_expense_versions
      `;
      await sql`
        WITH tag AS (
          INSERT INTO kanban_tags (id, id_board, name, color, created_at, updated_at)
          SELECT gen_random_uuid(), id_board, name || n, color, created_at, updated_at
          FROM kanban_tags CROSS JOIN generate_series(1, ${copies}::int) n
          RETURNING id
        ), card AS (
          INSERT INTO kanban_cards (id, id_board, id_column, title, position, created_at, updated_at)
          SELECT gen_random_uuid(), id_board, id_column, title || n, n, created_at, updated_at
          FROM kanban_cards CROSS JOIN generate_series(1, ${copies}::int) n
          RETURNING id
        )
        INSERT INTO kanban_card_tags (id_card, id_tag)
        SELECT card.id, tag.id FROM card CROSS JOIN tag
      `;
    };
    const countQueries = async (expectedLength: number) => {
      const counts: Record<string, number> = {};
      for (const [name, list] of Object.entries(lists)) {
        expect(await list(), name).toHaveLength(expectedLength);
        counts[name] = (await measure(list)).queries;
      }
      return counts;
    };

    const idUser = user.id;
    const label = "Item";
    await orquestrator.noteService.createNote({
      idUser,
      name: label,
      markdown: label,
    });
    await orquestrator.artifactService.publishArtifact(idUser, {
      title: label,
      html: `<main>${label}</main>`,
      visibility: ArtifactVisibility.Private,
    });
    await orquestrator.todoService.createTodo({ idUser, name: label });
    await orquestrator.monthlyExpenseService.createMonthlyExpense({
      idUser,
      name: label,
      month,
    });
    const tag = await orquestrator.kanbanService.createTag({
      idUser,
      name: label,
      color: "blue",
    });
    await orquestrator.kanbanService.createCard({
      idUser,
      columnId: columns[0].id,
      title: label,
      tagIds: [tag.id],
    });
    const short = await countQueries(1);
    await copyEveryItem(5);

    expect(Object.values(short).every((count) => count > 0)).toBe(true);
    expect(await countQueries(6)).toEqual(short);
  });

  test("a chat page reads the same amount however long the chat is", async () => {
    const user = await orquestrator.createUser();
    const webAddress = user.email ?? "";
    const page = await orquestrator.messagingService.receiveWebMessage(
      webAddress,
      { text: "First", clientMessageId: crypto.randomUUID() },
    );
    const chatId = page?.chat.id ?? "";
    const addTurns = (count: number) => orquestrator.database.sql`
      INSERT INTO messages (id, id_chat, turn_id, role, audience, content, created_at, updated_at)
      SELECT gen_random_uuid(), ${chatId}, turn_id, role, 'Both', jsonb_build_object('type', 'text', 'text', repeat('x', 1000)), now(), now()
      FROM (SELECT n, gen_random_uuid() AS turn_id FROM generate_series(1, ${count}::int) n) turn
      CROSS JOIN (VALUES (1, 'User'), (2, 'Assistant')) part(position, role)
      ORDER BY n, position
    `;
    const openPage = () =>
      measure(() =>
        new ChatRepository(database).findPageByWebAddress(webAddress, 5),
      );

    await addTurns(10);
    const short = await openPage();
    await addTurns(60);
    const long = await openPage();

    expect(short.characters).toBeGreaterThan(10_000);
    expect(long.queries).toBe(short.queries);
    expect(long.characters).toBeLessThan(short.characters + 1_000);
  });
});
