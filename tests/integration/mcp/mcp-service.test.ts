import { beforeEach, describe, expect, test, vi } from "vitest";
import { CashFlowTransactionType } from "~/modules/cash-flow/domain/cash-flow-transaction-type";
import { ToolTopic } from "~/modules/chat/domain/tool-exposure";
import { User } from "~/modules/identity/domain/user";
import {
  JsonRpcErrorCode,
  McpToolCallResultDTO,
} from "~/modules/mcp/contracts/http/json-rpc";
import { createAppGoogleLoginState } from "~/tests/support/create-app-google-login-state";
import { orquestrator } from "~/tests/support/orchestrator";

const publicOrigin = "https://chatbot.example";

function send(user: User, method: string, params?: Record<string, unknown>) {
  return orquestrator.mcpService.handleMessage(
    { jsonrpc: "2.0", id: 7, method, params },
    { idUser: user.id, publicOrigin },
  );
}

async function callTool(user: User, name: string, args: unknown) {
  const response = await send(user, "tools/call", { name, arguments: args });
  if (!response || !("result" in response)) {
    throw new Error(`Expected a tool result, got ${JSON.stringify(response)}`);
  }
  const result = McpToolCallResultDTO.parse(response.result);
  return { isError: result.isError, data: JSON.parse(result.content[0].text) };
}

function run(user: User, tool: string, operation: string, input = {}) {
  return callTool(user, tool, { operation, input });
}

async function createUserWithSpreadsheet() {
  const phoneNumber = "5511987654321";
  const user = new User("Finance tester", phoneNumber);
  user.bsuid = phoneNumber;
  await orquestrator.userRepository.create(user);
  const state = await createAppGoogleLoginState(
    orquestrator.authService,
    phoneNumber,
  );
  await orquestrator.authService.handleGoogleRedirect(state, "rightCode");
  await orquestrator.cashFlowService.addSpreadsheetUrl(
    phoneNumber,
    `https://docs.google.com/spreadsheets/d/${orquestrator.googleSheetsConfig.testSheetId}/edit`,
  );
  return { user, phoneNumber };
}

async function listTransactions(user: User, input = {}) {
  const { data } = await run(
    user,
    "chatbot_read",
    "get_latest_transactions",
    input,
  );
  return data.transactions;
}

describe("McpService", () => {
  beforeEach(async () => {
    orquestrator.cashFlowSpreadsheetGateway.reset();
    await orquestrator.clearDatabase();
  });

  test("negotiates the protocol and answers ping, notifications and unknown methods", async () => {
    const user = await orquestrator.createUser();

    expect(
      await send(user, "initialize", { protocolVersion: "2025-06-18" }),
    ).toMatchObject({
      id: 7,
      result: {
        protocolVersion: "2025-06-18",
        capabilities: { tools: {} },
        serverInfo: { name: "the-chatbot" },
      },
    });
    expect(
      await send(user, "initialize", { protocolVersion: "2099-01-01" }),
    ).toMatchObject({ result: { protocolVersion: "2025-11-25" } });
    expect(await send(user, "ping")).toEqual({
      jsonrpc: "2.0",
      id: 7,
      result: {},
    });
    expect(
      await orquestrator.mcpService.handleMessage(
        { jsonrpc: "2.0", method: "notifications/initialized" },
        { idUser: user.id, publicOrigin },
      ),
    ).toBeUndefined();
    expect(await send(user, "resources/list")).toMatchObject({
      error: { code: JsonRpcErrorCode.MethodNotFound },
    });
  });

  test("lists four router tools that expose only the external operations", async () => {
    const user = await orquestrator.createUser();

    const response = await send(user, "tools/list");
    const tools = (
      response && "result" in response ? response.result.tools : []
    ) as { name: string; description: string; annotations: object }[];
    const text = JSON.stringify(tools);

    expect(tools.map((tool) => tool.name)).toEqual([
      "chatbot_guide",
      "chatbot_read",
      "chatbot_write",
      "chatbot_destructive",
    ]);
    expect(tools[1].description).toContain("list_monthly_expenses");
    expect(tools[2].description).toContain("publish_artifact");
    expect(tools[3].description).toContain("delete_todo");
    expect(tools[3].annotations).toMatchObject({ destructiveHint: true });
    expect(text).not.toContain("reply_with_options");
    expect(text).not.toContain("delete_user_by_chat_channel_address");
  });

  test("guides a topic with each operation's tool and input schema", async () => {
    const user = await orquestrator.createUser();

    const guide = await callTool(user, "chatbot_guide", { topic: "todos" });
    const invalid = await callTool(user, "chatbot_guide", { topic: "chats" });

    expect(guide.isError).toBe(false);
    expect(guide.data.operations).toContainEqual(
      expect.objectContaining({
        operation: "update_todo",
        tool: "chatbot_write",
        inputSchema: expect.objectContaining({
          properties: expect.objectContaining({ todo_id: expect.anything() }),
        }),
      }),
    );
    expect(guide.data.operations).toContainEqual(
      expect.objectContaining({
        operation: "delete_todo",
        tool: "chatbot_destructive",
      }),
    );
    expect(invalid.isError).toBe(true);
    expect(invalid.data.message).toContain("kanban");
  });

  test("guides every topic, and every advertised operation belongs to one", async () => {
    const user = await orquestrator.createUser();
    const response = await send(user, "tools/list");
    const tools = (
      response && "result" in response ? response.result.tools : []
    ) as { name: string; description: string }[];

    const guided: string[] = [];
    for (const topic of Object.values(ToolTopic)) {
      const guide = await callTool(user, "chatbot_guide", { topic });
      expect(guide.data.operations, topic).not.toHaveLength(0);
      for (const { operation, tool } of guide.data.operations) {
        const router = tools.find((candidate) => candidate.name === tool);
        expect(router?.description).toContain(operation);
        guided.push(operation);
      }
    }
    const advertised = tools.flatMap(
      (tool) =>
        /^Operations: (.+)\.$/m.exec(tool.description)?.[1].split(", ") ?? [],
    );

    expect(guided.sort()).toEqual(advertised.sort());
  });

  test("keeps the operations made for external agents away from the chat agent", () => {
    const names = orquestrator.aiToolService
      .getDefinitions()
      .map((definition) => definition.name);

    expect(names).toContain("create_todos");
    expect(names.filter((name) => name.includes("kanban"))).toEqual([]);
    expect(names).not.toContain("delete_transaction");
    expect(names).not.toContain("pay_monthly_expense");
  });

  test("creates, reads, completes and deletes todos through the matching tools", async () => {
    const user = await orquestrator.createUser();

    const created = await run(user, "chatbot_write", "create_todos", {
      todos: [{ name: "Pagar o aluguel", status: "Pending" }],
    });
    const todoId = created.data.todos[0].id;
    const completed = await run(user, "chatbot_write", "update_todo", {
      todo_id: todoId,
      status: "Completed",
    });
    const listed = await run(user, "chatbot_read", "list_todos", {
      status: "Completed",
    });
    const deleted = await run(user, "chatbot_destructive", "delete_todo", {
      todo_id: todoId,
    });

    expect(created.isError).toBe(false);
    expect(completed.data.todo.status).toBe("Completed");
    expect(listed.data).toMatchObject({ count: 1, todos: [{ id: todoId }] });
    expect(deleted).toEqual({
      isError: false,
      data: { message: "Todo deleted" },
    });
  });

  test("refuses an operation sent through a tool with another risk, or unknown", async () => {
    const user = await orquestrator.createUser();

    const wrongTool = await run(user, "chatbot_read", "create_todos", {
      todos: [{ name: "Nada", status: "Pending" }],
    });
    const unknown = await run(user, "chatbot_write", "send_whatsapp");
    const invalidInput = await run(user, "chatbot_read", "list_todos", {
      status: "Someday",
    });

    expect(wrongTool).toMatchObject({
      isError: true,
      data: { code: "WrongTool" },
    });
    expect(wrongTool.data.message).toContain("chatbot_write");
    expect(unknown).toMatchObject({
      isError: true,
      data: { code: "UnknownOperation" },
    });
    expect(invalidInput).toMatchObject({
      isError: true,
      data: { code: "InvalidArguments" },
    });
    expect(
      await orquestrator.todoService.listTodos(user.id, { status: "Pending" }),
    ).toHaveLength(0);
  });

  test("keeps each user's data apart", async () => {
    const owner = await orquestrator.createUser();
    const stranger = await orquestrator.createUser();
    const created = await run(owner, "chatbot_write", "create_note", {
      name: "Senha do wifi",
      markdown: "Só minha",
    });
    const noteId = created.data.note.id;

    const listed = await run(stranger, "chatbot_read", "list_notes");
    const read = await run(stranger, "chatbot_read", "read_note", {
      note_id: noteId,
    });
    const deleted = await run(stranger, "chatbot_destructive", "delete_note", {
      note_id: noteId,
    });

    expect(listed.data.count).toBe(0);
    expect(read).toMatchObject({
      isError: true,
      data: { code: "NotFoundException" },
    });
    expect(deleted.isError).toBe(true);
    expect(await orquestrator.noteService.listNotes(owner.id)).toHaveLength(1);
  });

  test("updates notes and publishes artifacts with their public link", async () => {
    const user = await orquestrator.createUser();
    const note = await run(user, "chatbot_write", "create_note", {
      name: "Ideias",
      markdown: "# Ideias",
    });
    const renamed = await run(user, "chatbot_write", "update_note", {
      note_id: note.data.note.id,
      name: "Ideias de viagem",
    });

    const published = await run(user, "chatbot_write", "publish_artifact", {
      title: "Resumo do mês",
      html: "<main><h1>Resumo</h1></main>",
    });
    const artifactId = published.data.artifact.id;
    const shared = await run(user, "chatbot_write", "set_artifact_visibility", {
      artifact_id: artifactId,
      visibility: "public",
    });
    const replaced = await run(user, "chatbot_write", "replace_artifact", {
      artifact_id: artifactId,
      title: "Resumo do mês",
      html: "<main><h1>Resumo corrigido</h1></main>",
    });
    const listed = await run(user, "chatbot_read", "list_artifacts");
    const deleted = await run(user, "chatbot_destructive", "delete_artifact", {
      artifact_id: artifactId,
    });

    expect(renamed.data.note.name).toBe("Ideias de viagem");
    expect(published.data.artifact).toMatchObject({
      title: "Resumo do mês",
      visibility: "private",
      url: `${publicOrigin}/a/${artifactId}`,
    });
    expect(shared.data.artifact.visibility).toBe("public");
    expect(replaced.data.artifact).toMatchObject({
      version: 2,
      visibility: "public",
    });
    expect(listed.data.count).toBe(1);
    expect(deleted.data).toEqual({ message: "Artifact deleted" });
  });

  test("manages monthly bills", async () => {
    const user = await orquestrator.createUser();

    const created = await run(user, "chatbot_write", "create_monthly_expense", {
      name: "Energia",
      expected_amount: 180,
      due_day: 12,
    });
    const listed = await run(user, "chatbot_read", "list_monthly_expenses", {});

    expect(created.isError).toBe(false);
    expect(JSON.stringify(listed.data)).toContain("Energia");
  });

  test("creates a labeled card, edits it, moves it and deletes it", async () => {
    const user = await orquestrator.createUser();
    const { board } = (await run(user, "chatbot_read", "get_kanban_board"))
      .data;
    const [todo, doing] = board.columns;
    await run(user, "chatbot_write", "create_kanban_card", {
      column_id: doing.id,
      title: "Já em andamento",
    });
    const tag = await run(user, "chatbot_write", "create_kanban_tag", {
      name: "Casa",
      color: "teal",
    });
    const tagId = tag.data.tag.id;

    const created = await run(user, "chatbot_write", "create_kanban_card", {
      column_id: todo.id,
      title: "Trocar o filtro",
      description: "Modelo **X20**",
      due_date: "2026-12-30",
      tag_ids: [tagId],
    });
    const cardId = created.data.card.id;
    const edited = await run(user, "chatbot_write", "update_kanban_card", {
      card_id: cardId,
      title: "Trocar o filtro de água",
      clear_due_date: true,
    });
    const moved = await run(user, "chatbot_write", "move_kanban_card", {
      card_id: cardId,
      column_id: doing.id,
      position: 99,
    });

    expect(created.data.card).toMatchObject({
      columnId: todo.id,
      dueDate: "2026-12-30T12:00:00.000Z",
      tagIds: [tagId],
    });
    expect(edited.data.card).toMatchObject({
      title: "Trocar o filtro de água",
      description: "Modelo **X20**",
      tagIds: [tagId],
    });
    expect(edited.data.card.dueDate).toBeUndefined();
    expect(moved.data.card).toEqual({
      id: cardId,
      columnId: doing.id,
      position: 1,
    });

    const wrongTool = await run(user, "chatbot_write", "delete_kanban_card", {
      card_id: cardId,
    });
    const deleted = await run(
      user,
      "chatbot_destructive",
      "delete_kanban_card",
      { card_id: cardId },
    );
    const after = await run(user, "chatbot_read", "get_kanban_board");

    expect(wrongTool.data.code).toBe("WrongTool");
    expect(deleted.data).toEqual({ message: "Card deleted" });
    expect(
      after.data.board.cards.map((card: { title: string }) => card.title),
    ).toEqual(["Já em andamento"]);
  });

  test("manages Kanban columns and tags", async () => {
    const user = await orquestrator.createUser();
    const created = await run(user, "chatbot_write", "create_kanban_column", {
      name: "Esperando",
    });
    const columnId = created.data.column.id;
    const renamed = await run(user, "chatbot_write", "rename_kanban_column", {
      column_id: columnId,
      name: "Bloqueado",
    });
    const { board } = (await run(user, "chatbot_read", "get_kanban_board"))
      .data;
    const ids = board.columns.map((column: { id: string }) => column.id);
    const reordered = await run(
      user,
      "chatbot_write",
      "reorder_kanban_columns",
      { column_ids: ids.toReversed() },
    );
    const tag = await run(user, "chatbot_write", "create_kanban_tag", {
      name: "Casa",
      color: "teal",
    });
    const duplicate = await run(user, "chatbot_write", "create_kanban_tag", {
      name: "casa",
      color: "red",
    });
    const recolored = await run(user, "chatbot_write", "update_kanban_tag", {
      tag_id: tag.data.tag.id,
      color: "purple",
    });
    await run(user, "chatbot_write", "create_kanban_card", {
      column_id: columnId,
      title: "Some com a coluna",
    });
    const deletedTag = await run(
      user,
      "chatbot_destructive",
      "delete_kanban_tag",
      { tag_id: tag.data.tag.id },
    );
    const deletedColumn = await run(
      user,
      "chatbot_destructive",
      "delete_kanban_column",
      { column_id: columnId },
    );
    const after = await run(user, "chatbot_read", "get_kanban_board");

    expect(renamed.data.column.name).toBe("Bloqueado");
    expect(reordered.data.columns[0]).toMatchObject({
      id: columnId,
      position: 0,
    });
    expect(duplicate.data.code).toBe("ConflictException");
    expect(recolored.data.tag).toMatchObject({ name: "Casa", color: "purple" });
    expect(deletedTag.data).toEqual({ message: "Tag deleted" });
    expect(deletedColumn.data.columns).toHaveLength(3);
    expect(after.data.board).toMatchObject({ tags: [], cards: [] });
  });

  test("keeps each user's Kanban board apart", async () => {
    const owner = await orquestrator.createUser();
    const stranger = await orquestrator.createUser();
    const { board } = (await run(owner, "chatbot_read", "get_kanban_board"))
      .data;
    const card = await run(owner, "chatbot_write", "create_kanban_card", {
      column_id: board.columns[0].id,
      title: "Só meu",
    });

    const intruded = await run(
      stranger,
      "chatbot_write",
      "create_kanban_card",
      {
        column_id: board.columns[0].id,
        title: "Intruso",
      },
    );
    const deleted = await run(
      stranger,
      "chatbot_destructive",
      "delete_kanban_card",
      { card_id: card.data.card.id },
    );
    const after = await run(owner, "chatbot_read", "get_kanban_board");

    expect(intruded.data.code).toBe("NotFoundException");
    expect(deleted.data.code).toBe("NotFoundException");
    expect(after.data.board.cards).toHaveLength(1);
  });

  test("corrects and deletes any transaction the list returned", async () => {
    const { user, phoneNumber } = await createUserWithSpreadsheet();
    for (const [value, description] of [
      [40, "Pizza"],
      [15, "Sorvete"],
    ] as const) {
      await orquestrator.cashFlowService.addTransaction({
        type: CashFlowTransactionType.Expense,
        phoneNumber,
        date: new Date("2026-09-04T12:00:00.000Z"),
        value,
        category: "Delivery",
        description,
        bankAccount: "NuConta",
      });
    }
    const [pizza] = await listTransactions(user);
    const next = {
      type: "Expense",
      date: pizza.date,
      value: 45,
      category: "Delivery",
      description: "Pizza grande",
      bankAccount: "Caju",
    };

    const invented = await run(user, "chatbot_write", "update_transaction", {
      current: pizza,
      next: { ...next, category: "Restaurantes" },
    });
    const updated = await run(user, "chatbot_write", "update_transaction", {
      current: pizza,
      next,
    });
    const stale = await run(user, "chatbot_destructive", "delete_transaction", {
      ...pizza,
    });
    const [corrected] = await listTransactions(user);
    const deleted = await run(
      user,
      "chatbot_destructive",
      "delete_transaction",
      corrected,
    );

    expect(pizza).toMatchObject({ position: 0, value: -40, type: "Expense" });
    expect(await listTransactions(user, { limit: 1 })).toMatchObject([
      { position: 0, description: "Sorvete" },
    ]);
    expect(invented.data).toMatchObject({ code: "ValidationException" });
    expect(invented.data.message).toContain("Delivery");
    expect(updated.data).toMatchObject({
      message: "Transaction updated",
      bankAccountBalances: expect.any(Array),
    });
    expect(stale.data.code).toBe("ValidationException");
    expect(corrected).toMatchObject({
      value: -45,
      description: "Pizza grande",
      bankAccount: "Caju",
    });
    expect(deleted.data).toEqual({ message: "Transaction deleted" });
  });

  test("lists the position in the whole spreadsheet even when limited", async () => {
    const { user, phoneNumber } = await createUserWithSpreadsheet();
    expect(await listTransactions(user)).toEqual([]);
    for (const description of ["Primeira", "Segunda"]) {
      await orquestrator.cashFlowService.addTransaction({
        type: CashFlowTransactionType.Earning,
        phoneNumber,
        date: new Date("2026-09-04T12:00:00.000Z"),
        value: 10,
        category: "Salário",
        description,
        bankAccount: "NuConta",
      });
    }

    expect(await listTransactions(user, { limit: 1 })).toMatchObject([
      { position: 1, type: "Earning", description: "Segunda" },
    ]);
    expect(await listTransactions(user, { limit: 9 })).toHaveLength(2);
  });

  test("corrects a transfer as a pair and deletes both entries from one", async () => {
    const { user, phoneNumber } = await createUserWithSpreadsheet();
    await orquestrator.cashFlowService.transferBetweenBankAccounts({
      phoneNumber,
      date: new Date("2026-09-04T12:00:00.000Z"),
      value: 100,
      description: "",
      from: "NuConta",
      to: "Caju",
    });
    const [source] = await listTransactions(user);

    const updated = await run(user, "chatbot_write", "update_transfer", {
      transfer_id: source.transferId,
      from: "Caju",
      to: "NuConta",
      value: 80,
      date: "2026-09-05",
      description: "Volta",
    });
    const entries = await listTransactions(user);
    await run(user, "chatbot_destructive", "delete_transaction", entries[1]);

    expect(updated.isError).toBe(false);
    expect(entries).toMatchObject([
      { value: -80, bankAccount: "Caju", date: "2026-09-05" },
      { value: 80, bankAccount: "NuConta", description: "Volta" },
    ]);
    expect(await listTransactions(user)).toEqual([]);
  });

  test("changes, pays and archives a monthly bill", async () => {
    const { user } = await createUserWithSpreadsheet();
    const created = await run(user, "chatbot_write", "create_monthly_expense", {
      name: "Internet",
      due_day: 12,
      category: "Telefone, internet e TV",
      default_bank_account: "Caju",
      month: "2026-08",
    });
    const expenseId = created.data.expense.id;
    const payment = {
      expense_id: expenseId,
      month: "2026-09",
      bank_account: "NuConta",
      category: "Telefone, internet e TV",
      date: "2026-09-03",
    };

    const withoutAmount = await run(
      user,
      "chatbot_write",
      "pay_monthly_expense",
      payment,
    );
    const updated = await run(user, "chatbot_write", "update_monthly_expense", {
      expense_id: expenseId,
      expected_amount: 120.25,
      clear_due_day: true,
      month: "2026-09",
    });
    const paid = await run(
      user,
      "chatbot_write",
      "pay_monthly_expense",
      payment,
    );
    const paidAgain = await run(
      user,
      "chatbot_write",
      "pay_monthly_expense",
      payment,
    );
    const transactions = await listTransactions(user);
    const august = await run(user, "chatbot_read", "list_monthly_expenses", {
      month: "2026-08",
    });
    const archived = await run(
      user,
      "chatbot_destructive",
      "archive_monthly_expense",
      { expense_id: expenseId },
    );
    const current = await run(user, "chatbot_read", "list_monthly_expenses");

    expect(created.data.expense).toMatchObject({
      month: "2026-08",
      defaultBankAccount: "Caju",
    });
    expect(withoutAmount.data.code).toBe("ValidationException");
    expect(updated.data.expense).toMatchObject({ expectedAmount: 120.25 });
    expect(updated.data.expense.dueDay).toBeUndefined();
    expect(paid.data).toMatchObject({
      expense: { isPaid: true, month: "2026-09" },
      bankAccountBalances: expect.any(Array),
    });
    expect(paidAgain.data.code).toBe("ValidationException");
    expect(transactions).toMatchObject([
      { value: -120.25, paymentId: `${expenseId}:2026-09` },
    ]);
    expect(august.data.expenses).toMatchObject([{ dueDay: 12, isPaid: false }]);
    expect(archived.data).toEqual({ message: "Monthly expense archived" });
    expect(current.data.count).toBe(0);
  });

  test("never records a second expense for a bill that was only marked as paid", async () => {
    const { user } = await createUserWithSpreadsheet();
    const created = await run(user, "chatbot_write", "create_monthly_expense", {
      name: "Internet",
      expected_amount: 100,
    });
    const expenseId = created.data.expense.id;
    const payment = {
      expense_id: expenseId,
      bank_account: "NuConta",
      category: "Telefone, internet e TV",
      date: "2026-09-03",
    };
    await run(user, "chatbot_write", "set_monthly_expense_paid", {
      expense_id: expenseId,
      is_paid: true,
    });

    const refused = await run(
      user,
      "chatbot_write",
      "pay_monthly_expense",
      payment,
    );
    const afterRefusal = await listTransactions(user);
    await run(user, "chatbot_write", "set_monthly_expense_paid", {
      expense_id: expenseId,
      is_paid: false,
    });
    const paid = await run(
      user,
      "chatbot_write",
      "pay_monthly_expense",
      payment,
    );

    expect(refused.data.message).toContain("already marked as paid");
    expect(afterRefusal).toEqual([]);
    expect(paid.data.expense.isPaid).toBe(true);
    expect(await listTransactions(user)).toHaveLength(1);
  });

  test("lists the latest transactions although an older row cannot be read", async () => {
    const { user } = await createUserWithSpreadsheet();
    const row = {
      sheetId: "sheet",
      date: new Date("2026-09-04T12:00:00.000Z"),
      value: -40,
      category: "Delivery",
      description: "Pizza",
      bankAccount: "NuConta",
    };
    const read = vi
      .spyOn(orquestrator.cashFlowSpreadsheetGateway, "getAllTransactions")
      .mockResolvedValue([{ ...row, value: Number.NaN }, row]);

    const latest = await listTransactions(user, { limit: 1 });
    read.mockRestore();

    expect(latest).toMatchObject([{ position: 1, date: "2026-09-04" }]);
  });

  test("reads the published HTML of an artifact only for its owner", async () => {
    const owner = await orquestrator.createUser();
    const stranger = await orquestrator.createUser();
    const html = "<main><h1>Resumo</h1></main>";
    const published = await run(owner, "chatbot_write", "publish_artifact", {
      title: "Resumo",
      html,
      visibility: "public",
    });
    const input = { artifact_id: published.data.artifact.id };

    const read = await run(owner, "chatbot_read", "read_artifact", input);
    const refused = await run(stranger, "chatbot_read", "read_artifact", input);

    expect(read.data).toEqual({ artifact: published.data.artifact, html });
    expect(refused.data.code).toBe("NotFoundException");
  });
});
