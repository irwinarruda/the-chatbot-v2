import { container } from "~/client/shared/container";
import { bootstrapAppContainer } from "~/client/shared/container/app";

const Id = "00000000-0000-4000-8000-000000000001";

interface SentRequest {
  request: string;
  headers?: HeadersInit;
  body?: unknown;
  keepalive?: boolean;
}

function recordRequests() {
  const sent: SentRequest[] = [];
  vi.stubGlobal("fetch", async (url: string, options: RequestInit = {}) => {
    const { method = "GET", headers, body, keepalive } = options;
    sent.push({
      request: `${method} ${url}`,
      headers,
      body: body instanceof Blob ? `${body.size} bytes` : body,
      keepalive,
    });
    return new Response("{}", { status: 503 });
  });
  return sent;
}

async function requestsOf(send: () => Promise<unknown>[]) {
  const sent = recordRequests();
  await Promise.allSettled(send());
  return sent;
}

describe("the browser", () => {
  beforeEach(() => bootstrapAppContainer({ onUnauthorized() {} }));
  afterEach(() => vi.unstubAllGlobals());

  test("sends the same requests about todos", async () => {
    const todos = container.get("ITodoRepository");
    const sent = await requestsOf(() => [
      todos.listTodos(),
      todos.listTodos({ due: "all", status: "all", q: "" }),
      todos.listTodos({
        due: "with_due_date",
        status: "Pending",
        q: "rent & fees",
        dueDate: "2031-05-04",
      }),
      todos.getTodo(Id),
      todos.createTodo({ name: "Pay rent", dueDate: "2031-05-04" }),
      todos.updateTodo(Id, { status: "Completed", dueDate: null }),
      todos.updateTodo(Id, { description: "Before noon" }),
      todos.deleteTodo(Id),
    ]);
    expect(sent).toMatchSnapshot();
  });

  test("sends the same requests about notes", async () => {
    const notes = container.get("INoteRepository");
    const sent = await requestsOf(() => [
      notes.listNotes(),
      notes.listNotes(""),
      notes.listNotes("trip & food"),
      notes.getNote(Id),
      notes.createNote({ name: "Trip", markdown: "# Lisbon" }),
      notes.updateNote(Id, { markdown: "" }),
      notes.deleteNote(Id),
      notes.refineNote({ markdown: "# Lisbon", instruction: "Shorter" }),
    ]);
    expect(sent).toMatchSnapshot();
  });

  test("sends the same requests about the Kanban board", async () => {
    const kanban = container.get("IKanbanRepository");
    const sent = await requestsOf(() => [
      kanban.getBoard(),
      kanban.createColumn({ name: "Later" }),
      kanban.renameColumn(Id, { name: "Someday" }),
      kanban.reorderColumns({ columnIds: [Id] }),
      kanban.deleteColumn(Id),
      kanban.createTag({ name: "Home", color: "blue" }),
      kanban.updateTag(Id, { color: "red" }),
      kanban.deleteTag(Id),
      kanban.createCard({ columnId: Id, title: "Sink", placement: "top" }),
      kanban.updateCard(Id, { title: "Tap", dueDate: null }),
      kanban.moveCard(Id, { columnId: Id, position: 2 }),
      kanban.deleteCard(Id),
    ]);
    expect(sent).toMatchSnapshot();
  });

  test("sends the same requests about artifacts", async () => {
    const artifacts = container.get("IArtifactRepository");
    const sent = await requestsOf(() => [
      artifacts.listArtifacts(),
      artifacts.getArtifact(Id),
      artifacts.changeVisibility(Id, "public"),
      artifacts.deleteArtifact(Id),
      artifacts.getUploadTokenStatus(),
      artifacts.rotateUploadToken(),
      artifacts.revokeUploadToken(),
    ]);
    expect(sent).toMatchSnapshot();
  });

  test("sends the same requests about connected apps", async () => {
    const connectedApps = container.get("IConnectedAppRepository");
    const sent = await requestsOf(() => [
      connectedApps.listConnectedApps(),
      connectedApps.revokeConnectedApp(Id),
    ]);
    expect(sent).toMatchSnapshot();
  });

  test("sends the same requests about cash flow", async () => {
    const cashFlow = container.get("ICashFlowRepository");
    const transaction = {
      position: 3,
      type: "Expense",
      date: "2031-05-04",
      value: -42.5,
      category: "Delivery",
      description: "Feira",
      bankAccount: "NuConta",
      paymentId: "payment-1",
    } as const;
    const { type, date, category, description, bankAccount } = transaction;
    const saved = { type, date, value: 50, category, description, bankAccount };
    const transfer = {
      id: Id,
      from: "NuConta",
      to: "Caju",
      value: 10,
      date,
      description: "",
    };
    const sent = await requestsOf(() => [
      cashFlow.load(),
      cashFlow.create(saved),
      cashFlow.updateTransaction(transaction, saved),
      cashFlow.deleteTransaction(transaction),
      cashFlow.createTransfer(transfer),
      cashFlow.replaceTransfer(transfer),
      cashFlow.deleteTransfer(Id),
      cashFlow.sync({
        date,
        currentBalance: 100,
        category,
        description,
        bankAccount,
      }),
      cashFlow.getSpreadsheetPicker(),
      cashFlow.connectSpreadsheet("https://docs.google.com/spreadsheets/d/a"),
    ]);
    expect(sent).toMatchSnapshot();
  });

  test("sends the same requests about monthly bills", async () => {
    const bills = container.get("IMonthlyExpenseRepository");
    const sent = await requestsOf(() => [
      bills.list(),
      bills.list("2031-05"),
      bills.create({ name: "Rent", dueDay: 5 }),
      bills.update(Id, { dueDay: null }),
      bills.archive(Id),
      bills.setPaid(Id, { isPaid: true, month: "2031-05" }),
      bills.payFromAccount(Id, {
        month: "2031-05",
        bankAccount: "NuConta",
        category: "Delivery",
        date: "2031-05-05",
      }),
    ]);
    expect(sent).toMatchSnapshot();
  });

  test("sends the same requests about the chat, the session and a consent", async () => {
    const chat = container.get("IChatRepository");
    const session = container.get("ISessionRepository");
    const consent = container.get("IOAuthConsentRepository");
    const query = "client_id=grok&state=a%20b";
    const sent = await requestsOf(() => [
      chat.getChat(),
      chat.getChat(0),
      chat.getChat(12),
      chat.sendMessage({ clientMessageId: Id, text: "Hello" }),
      chat.sendAudio({
        blob: new Blob(["sound"]),
        mimeType: "audio/ogg",
        clientMessageId: Id,
      }),
      session.getCurrentUser(),
      session.logout(),
      consent.getPrompt(query),
      consent.decide(query, "approve"),
    ]);
    expect(sent).toMatchSnapshot();
  });
});
