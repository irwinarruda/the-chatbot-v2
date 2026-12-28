import { createHash } from "node:crypto";
import { User } from "~/modules/identity/domain/user";
import { routes } from "~/routes";
import { createAppGoogleLoginState } from "~/tests/support/create-app-google-login-state";
import { createHttpRecorder } from "~/tests/support/http-recorder";
import { orquestrator } from "~/tests/support/orchestrator";

vi.mock("~/server/production", () => ({
  getServer: () => {
    const { config, ...server } = orquestrator.server;
    const r2 = { ...config.r2, publicUrl: "https://files.example" };
    return { ...server, config: { ...config, r2 } };
  },
}));

const PhoneNumber = "5511987654321";
const Missing = "00000000-0000-4000-8000-000000000000";
const PublicPaths = /\/auth\/(login|logout|redirect)$/;
const Methods = ["GET", "POST", "PUT", "PATCH", "DELETE"];

interface RouteNode {
  path?: string;
  file?: string;
  children?: RouteNode[];
}

function webApiPaths(node: RouteNode): string[] {
  const own = node.path?.startsWith("/api/v1/web/") ? [node.path] : [];
  return [...own, ...(node.children ?? []).flatMap(webApiPaths)];
}

async function signIn() {
  const user = new User("Ana Souza", undefined, "ana@example.com");
  await orquestrator.userRepository.create(user);
  await orquestrator.addAllowedWebId("ana@example.com");
  return { token: await orquestrator.authService.createWebToken(user) };
}

async function signInWithSpreadsheet() {
  const owner = Object.assign(new User("Ana Souza", PhoneNumber), {
    bsuid: PhoneNumber,
  });
  await orquestrator.userRepository.create(owner);
  const state = await createAppGoogleLoginState(
    orquestrator.authService,
    PhoneNumber,
  );
  await orquestrator.authService.handleGoogleRedirect(state, "rightCode");
  const user = await orquestrator.authService.getUserById(owner.id);
  if (!user) throw new Error("The signed-in user must exist");
  return { token: await orquestrator.authService.createWebToken(user) };
}

describe("the HTTP API", () => {
  beforeEach(async () => {
    orquestrator.cashFlowSpreadsheetGateway.reset();
    await orquestrator.clearDatabase();
  });

  test("refuses a visitor and another site on every web endpoint", async () => {
    const http = createHttpRecorder();
    for (const path of webApiPaths(routes as RouteNode)) {
      if (PublicPaths.test(path)) continue;
      for (const method of Methods) {
        const url = path.replace(/\$\w+/g, Missing);
        await http.send(method, url);
      }
      await http.send("POST", path.replace(/\$\w+/g, Missing), {
        headers: { origin: "https://elsewhere.example" },
      });
    }
    expect(http.transcript()).toMatchSnapshot();
  });

  test("guards a web endpoint whose path arrives percent-encoded", async () => {
    const http = createHttpRecorder();
    const { token } = await signIn();
    const path = "/api/v1/%77eb/todos";
    const body = { name: "Pay rent" };
    const forged = await http.send("POST", path, {
      token,
      body,
      headers: { origin: "https://elsewhere.example" },
    });
    const visitor = await http.send("POST", path, { body });
    const reading = await http.send("GET", path);
    const signedIn = await http.send("POST", path, { token, body });
    expect(
      [forged, visitor, reading, signedIn].map(({ status }) => status),
    ).toEqual([403, 401, 401, 200]);
  });

  test("runs no web endpoint whose path arrives in another casing", async () => {
    const http = createHttpRecorder();
    const { token } = await signIn();
    const createTodo = vi.spyOn(orquestrator.todoService, "createTodo");
    const authenticate = vi.spyOn(
      orquestrator.authService,
      "authenticateWebUser",
    );
    for (const path of ["/API/v1/web/todos", "/api/v1/%57EB/todos"]) {
      await http.send("POST", path, { token, body: { name: "Pay rent" } });
      await http.send("GET", path, { token });
    }
    expect(createTodo).not.toHaveBeenCalled();
    expect(authenticate).not.toHaveBeenCalled();
    createTodo.mockRestore();
    authenticate.mockRestore();
  });

  test("answers about todos", async () => {
    const http = createHttpRecorder();
    const { token } = await signIn();
    const path = "/api/v1/web/todos";
    const { todo } = await http.sendJson("POST", path, {
      token,
      body: {
        name: "  Pay rent ",
        description: "Before noon",
        dueDate: "2031-05-04",
        isExtra: true,
      },
    });
    await http.send("POST", path, { token, body: { name: "Buy milk" } });
    await http.send("POST", path, { token, body: { name: "" } });
    await http.send("POST", path, { token, body: { dueDate: "tomorrow" } });
    await http.send("POST", path, { token, raw: "{" });
    await http.send("POST", path, {
      token,
      raw: "{",
      headers: { "content-type": "application/json" },
    });
    for (const query of [
      "",
      "?q=milk",
      "?due=with_due_date",
      "?due=without_due_date&status=Pending",
      "?due=nonsense&status=nonsense",
      "?status=Completed",
      "?dueDate=2031-05-04",
      "?dueDate=nonsense",
    ]) {
      await http.send("GET", `${path}${query}`, { token });
    }
    for (const id of [todo.id, Missing, "nope"]) {
      await http.send("GET", `${path}/${id}`, { token });
    }
    await http.send("PATCH", `${path}/${todo.id}`, {
      token,
      body: { status: "Completed", dueDate: null },
    });
    await http.send("PATCH", `${path}/${todo.id}`, {
      token,
      body: { name: "Pay the rent", dueDate: "2031-06-04" },
    });
    await http.send("PATCH", `${path}/${todo.id}`, { token, body: {} });
    await http.send("PATCH", `${path}/nope`, { token, body: { name: "" } });
    await http.send("PATCH", `${path}/nope`, { token, body: { name: "A" } });
    await http.send("PATCH", `${path}/${Missing}`, { token, body: {} });
    for (const id of [todo.id, todo.id, "nope"]) {
      await http.send("DELETE", `${path}/${id}`, { token });
    }
    expect(http.transcript()).toMatchSnapshot();
  });

  test("answers about notes", async () => {
    const http = createHttpRecorder();
    const { token } = await signIn();
    const path = "/api/v1/web/notes";
    const { note } = await http.sendJson("POST", path, {
      token,
      body: { name: " Trip ", markdown: "# Lisbon\n\nPack light." },
    });
    await http.send("POST", path, { token, body: { name: "Bare" } });
    await http.send("POST", path, { token, body: { name: "" } });
    await http.send("GET", path, { token });
    await http.send("GET", `${path}?q=lisbon`, { token });
    for (const id of [note.id, Missing, "nope"]) {
      await http.send("GET", `${path}/${id}`, { token });
    }
    await http.send("PATCH", `${path}/${note.id}`, {
      token,
      body: { markdown: "" },
    });
    await http.send("PATCH", `${path}/${note.id}`, { token, body: {} });
    await http.send("PATCH", `${path}/nope`, { token, body: { name: "" } });
    await http.send("PATCH", `${path}/nope`, { token, body: { name: "A" } });
    orquestrator.aiGateway.scriptedTexts.push("# Lisbon, refined");
    await http.send("POST", `${path}/refine`, {
      token,
      body: { markdown: "# Lisbon", instruction: "Shorter" },
    });
    await http.send("POST", `${path}/refine`, { token, body: {} });
    for (const id of [note.id, note.id, "nope"]) {
      await http.send("DELETE", `${path}/${id}`, { token });
    }
    expect(http.transcript()).toMatchSnapshot();
  });

  test("answers about the Kanban board", async () => {
    const http = createHttpRecorder();
    const { token } = await signIn();
    const path = "/api/v1/web/kanban";
    await http.send("GET", path, { token });
    const { column } = await http.sendJson("POST", `${path}/columns`, {
      token,
      body: { name: " Later " },
    });
    await http.send("POST", `${path}/columns`, { token, body: { name: "" } });
    for (const id of [column.id, Missing, "nope"]) {
      await http.send("PATCH", `${path}/columns/${id}`, {
        token,
        body: { name: "Someday" },
      });
    }
    await http.send("PATCH", `${path}/columns/nope`, { token, body: {} });
    const { board } = await http.sendJson("GET", path, { token });
    const columnIds: string[] = board.columns.map(
      ({ id }: { id: string }) => id,
    );
    await http.send("PATCH", `${path}/columns/reorder`, {
      token,
      body: { columnIds: [...columnIds].reverse() },
    });
    await http.send("PATCH", `${path}/columns/reorder`, {
      token,
      body: { columnIds: [Missing] },
    });
    const { tag } = await http.sendJson("POST", `${path}/tags`, {
      token,
      body: { name: "Home", color: "blue" },
    });
    await http.send("POST", `${path}/tags`, {
      token,
      body: { name: "home", color: "blue" },
    });
    await http.send("POST", `${path}/tags`, {
      token,
      body: { name: "Work", color: "pink" },
    });
    for (const id of [tag.id, Missing, "nope"]) {
      await http.send("PATCH", `${path}/tags/${id}`, {
        token,
        body: { color: "red" },
      });
    }
    const { card } = await http.sendJson("POST", `${path}/cards`, {
      token,
      body: {
        columnId: column.id,
        title: "Fix the sink",
        description: "Kitchen",
        dueDate: "2031-05-04",
        tagIds: [tag.id],
      },
    });
    await http.send("POST", `${path}/cards`, {
      token,
      body: { columnId: column.id, title: "Call Bia", placement: "top" },
    });
    await http.send("POST", `${path}/cards`, {
      token,
      body: { columnId: Missing, title: "Lost" },
    });
    await http.send("PATCH", `${path}/cards/${card.id}`, {
      token,
      body: { title: "Fix the tap", dueDate: null, tagIds: [] },
    });
    await http.send("PATCH", `${path}/cards/${card.id}`, {
      token,
      body: { columnId: columnIds[0], dueDate: "2031-06-04" },
    });
    await http.send("PATCH", `${path}/cards/nope`, {
      token,
      body: { title: "" },
    });
    await http.send("PATCH", `${path}/cards/${card.id}/move`, {
      token,
      body: { columnId: column.id, position: 0 },
    });
    await http.send("PATCH", `${path}/cards/nope/move`, { token, body: {} });
    await http.send("GET", path, { token });
    for (const id of [card.id, Missing, "nope"]) {
      await http.send("DELETE", `${path}/cards/${id}`, { token });
      await http.send("DELETE", `${path}/tags/${id}`, { token });
    }
    for (const id of [tag.id, column.id, Missing, "nope"]) {
      await http.send("DELETE", `${path}/tags/${id}`, { token });
      await http.send("DELETE", `${path}/columns/${id}`, { token });
    }
    await http.send("GET", path, {
      token,
      headers: { cookie: `web_auth_token=${token}; locale=pt-BR` },
    });
    expect(http.transcript()).toMatchSnapshot();
  });

  test("answers about artifacts", async () => {
    const http = createHttpRecorder();
    const { token } = await signIn();
    const path = "/api/v1/web/artifacts";
    await http.send("GET", `${path}/token`, { token });
    const { token: bearer } = await http.sendJson("POST", `${path}/token`, {
      token,
    });
    await http.send("GET", `${path}/token`, { token });
    const page = { title: "Trip", html: "<h1>Lisbon</h1>" };
    const { artifact } = await http.sendJson("POST", "/api/v1/artifacts", {
      bearer,
      body: page,
    });
    await http.send("POST", "/api/v1/artifacts", { bearer, body: {} });
    await http.send("POST", "/api/v1/artifacts", { body: page });
    await http.send("POST", "/api/v1/artifacts", { bearer: "x", body: {} });
    await http.send("POST", "/api/v1/artifacts", {
      bearer,
      body: page,
      headers: { "content-length": "99999999" },
    });
    await http.send("PUT", `/api/v1/artifacts/${artifact.id}`, {
      bearer,
      body: { ...page, visibility: "public" },
    });
    await http.send("PUT", "/api/v1/artifacts/nope", { body: page });
    await http.send("PUT", `/api/v1/artifacts/${Missing}`, {
      bearer,
      body: page,
    });
    await http.send("GET", `/api/v1/artifacts/${artifact.id}`);
    for (const visibility of ["private", "everyone"]) {
      await http.send("PATCH", `${path}/${artifact.id}`, {
        token,
        body: { visibility },
      });
    }
    await http.send("PATCH", `${path}/nope`, { token, body: {} });
    await http.send("GET", `/api/v1/artifacts/${artifact.id}`);
    await http.send("GET", `/api/v1/artifacts/${artifact.id}`, { token });
    await http.send("GET", "/api/v1/artifacts/nope", { token: "stale" });
    await http.send("GET", path, { token });
    for (const id of [artifact.id, artifact.id, "nope"]) {
      await http.send("DELETE", `${path}/${id}`, { token });
    }
    await http.send("DELETE", `${path}/token`, { token });
    await http.send("POST", "/api/v1/artifacts", { bearer, body: page });
    expect(http.transcript()).toMatchSnapshot();
  });

  test("answers about cash flow", async () => {
    const http = createHttpRecorder();
    const { token } = await signInWithSpreadsheet();
    const path = "/api/v1/web/cash-flow";
    const transaction = {
      type: "Expense",
      date: "2031-05-04",
      value: 42.5,
      category: "Delivery",
      description: "Feira",
      bankAccount: "NuConta",
    };
    const transfer = {
      id: "00000000-0000-4000-8000-000000000001",
      date: "2031-05-04",
      value: 10,
      from: "NuConta",
      to: "Caju",
      description: "Reserva",
    };
    await http.send("GET", path, { token });
    await http.send("GET", `${path}/spreadsheet`, { token });
    await http.send("PUT", `${path}/spreadsheet`, {
      token,
      body: { url: "https://example.com" },
    });
    await http.send("PUT", `${path}/spreadsheet`, { token, body: {} });
    await http.send("PUT", `${path}/spreadsheet`, {
      token,
      body: {
        url: `https://docs.google.com/spreadsheets/d/${orquestrator.googleSheetsConfig.testSheetId}/edit`,
      },
    });
    await http.send("GET", path, { token });
    await http.send("POST", `${path}/transactions`, {
      token,
      body: transaction,
    });
    await http.send("POST", `${path}/transactions`, {
      token,
      body: { ...transaction, value: -1 },
    });
    const dashboard = await http.sendJson("GET", path, { token });
    const { position, date, value, category, description, bankAccount } =
      dashboard.transactions[0];
    const current = { date, value, category, description, bankAccount };
    await http.send("PATCH", `${path}/transactions/${position}`, {
      token,
      body: { current, next: { ...transaction, value: 50 } },
    });
    await http.send("PATCH", `${path}/transactions/nope`, { token, body: {} });
    await http.send("DELETE", `${path}/transactions/${position}`, {
      token,
      body: current,
    });
    await http.send("DELETE", `${path}/transactions/${position}`, {
      token,
      body: { ...current, value: -50 },
    });
    await http.send("DELETE", `${path}/transactions/-1`, { token, body: {} });
    await http.send("POST", `${path}/transfers`, { token, body: transfer });
    await http.send("POST", `${path}/transfers`, { token, body: {} });
    await http.send("GET", path, { token });
    await http.send("PATCH", `${path}/transfers/${transfer.id}`, {
      token,
      body: { ...transfer, value: 12 },
    });
    await http.send("PATCH", `${path}/transfers/${Missing}`, {
      token,
      body: transfer,
    });
    await http.send("PATCH", `${path}/transfers/nope`, { token, body: {} });
    for (const id of [transfer.id, Missing, "nope"]) {
      await http.send("DELETE", `${path}/transfers/${id}`, { token });
    }
    await http.send("POST", `${path}/sync`, {
      token,
      body: {
        date: "2031-05-05",
        currentBalance: 100,
        category: "Delivery",
        description: "Conferência",
        bankAccount: "NuConta",
      },
    });
    await http.send("POST", `${path}/sync`, { token, body: {} });
    await http.send("GET", path, { token });
    expect(http.transcript()).toMatchSnapshot();
  });

  test("asks for a phone number before anything else about cash flow", async () => {
    const http = createHttpRecorder();
    const { token } = await signIn();
    for (const [method, path] of [
      ["GET", ""],
      ["GET", "/spreadsheet"],
      ["PUT", "/spreadsheet"],
      ["POST", "/sync"],
      ["POST", "/transactions"],
      ["PATCH", "/transactions/nope"],
      ["DELETE", "/transactions/nope"],
      ["POST", "/transfers"],
      ["PATCH", "/transfers/nope"],
      ["DELETE", "/transfers/nope"],
    ]) {
      await http.send(method, `/api/v1/web/cash-flow${path}`, {
        token,
        body: method === "GET" ? undefined : {},
      });
    }
    await http.send("POST", "/api/v1/web/monthly-expenses/nope/bank-payment", {
      token,
      body: {},
    });
    expect(http.transcript()).toMatchSnapshot();
  });

  test("answers about monthly bills", async () => {
    const http = createHttpRecorder();
    const { token } = await signInWithSpreadsheet();
    await http.send("PUT", "/api/v1/web/cash-flow/spreadsheet", {
      token,
      body: {
        url: `https://docs.google.com/spreadsheets/d/${orquestrator.googleSheetsConfig.testSheetId}/edit`,
      },
    });
    const path = "/api/v1/web/monthly-expenses";
    const { expense } = await http.sendJson("POST", path, {
      token,
      body: {
        name: " Rent ",
        expectedAmount: 1500,
        dueDay: 5,
        category: "Delivery",
        defaultBankAccount: "NuConta",
        month: "2031-05",
      },
    });
    await http.send("POST", path, { token, body: { name: "Gym" } });
    await http.send("POST", path, { token, body: { name: "", dueDay: 40 } });
    for (const query of ["?month=2031-05", "?month=2031-13"]) {
      await http.send("GET", `${path}${query}`, { token });
    }
    for (const id of [expense.id, Missing, "nope"]) {
      await http.send("PATCH", `${path}/${id}`, {
        token,
        body: { dueDay: null, name: "Rent and fees", month: "2031-05" },
      });
      await http.send("PATCH", `${path}/${id}/payment`, {
        token,
        body: { isPaid: true, month: "2031-05" },
      });
    }
    await http.send("PATCH", `${path}/nope`, { token, body: { name: "" } });
    await http.send("PATCH", `${path}/${expense.id}/payment`, {
      token,
      body: { isPaid: false, month: "2031-05" },
    });
    const payment = {
      month: "2031-05",
      bankAccount: "NuConta",
      category: "Delivery",
      date: "2031-05-05",
    };
    for (const id of [expense.id, expense.id, Missing, "nope"]) {
      await http.send("POST", `${path}/${id}/bank-payment`, {
        token,
        body: payment,
      });
    }
    await http.send("POST", `${path}/nope/bank-payment`, { token, body: {} });
    await http.send("GET", `${path}?month=2031-05`, { token });
    for (const id of [expense.id, expense.id, "nope"]) {
      await http.send("DELETE", `${path}/${id}`, { token });
    }
    expect(http.transcript()).toMatchSnapshot();
  });

  test("answers about the web chat", async () => {
    const http = createHttpRecorder();
    const { token } = await signIn();
    const path = "/api/v1/web/messages";
    await http.send("GET", path, { token });
    await http.send("GET", `${path}?before=nope`, { token });
    await http.send("GET", `${path}?before=1`, { token });
    await http.send("POST", path, {
      token,
      body: {
        clientMessageId: "00000000-0000-4000-8000-000000000001",
        text: "Hello",
      },
    });
    await http.send("POST", path, { token, body: { text: "" } });
    await http.send("GET", path, { token });
    const audio = { token, raw: "sound" };
    await http.send("POST", "/api/v1/web/audio", {
      ...audio,
      headers: { "content-type": "text/plain" },
    });
    await http.send("POST", "/api/v1/web/audio", {
      ...audio,
      headers: { "content-type": "audio/ogg" },
    });
    await http.send("POST", "/api/v1/web/audio", {
      ...audio,
      headers: {
        "content-type": "audio/ogg",
        "x-client-message-id": "00000000-0000-4000-8000-000000000002",
      },
    });
    expect(http.transcript()).toMatchSnapshot();
  });

  test("signs people in and out", async () => {
    const http = createHttpRecorder();
    const { token } = await signIn();
    await http.send("GET", "/api/v1/web/auth/me", { token });
    const login = await http.send(
      "GET",
      "/api/v1/web/auth/login?redirect=/todo",
    );
    await http.send("GET", "/api/v1/web/auth/redirect?state=forged&code=x");
    const cookie = login.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; ");
    const state = new URL(login.headers.get("location") ?? "").searchParams.get(
      "state",
    );
    for (const code of ["wrongCode", "rightCode"]) {
      await http.send(
        "GET",
        `/api/v1/web/auth/redirect?state=${state}&code=${code}`,
        { headers: { cookie } },
      );
    }
    await http.send("POST", "/api/v1/web/auth/logout", { token });
    await http.send("GET", "/g/nope");
    await http.send("GET", "/api/v1/google/redirect?state=forged&code=x");
    const state0 = state ?? "";
    expect(http.transcript().replaceAll(state0, "<state>")).toMatchSnapshot();
  });

  test("connects an MCP client", async () => {
    const http = createHttpRecorder();
    const { token } = await signIn();
    for (const path of [
      "/.well-known/oauth-protected-resource",
      "/.well-known/oauth-protected-resource/api/v1/mcp",
      "/.well-known/oauth-authorization-server",
    ]) {
      await http.send("GET", path);
      await http.send("OPTIONS", path);
    }
    const redirectUri = "https://grok.example/callback";
    const client = await http.sendJson("POST", "/api/v1/oauth/register", {
      body: { client_name: "Grok", redirect_uris: [redirectUri] },
    });
    for (const body of [{ redirect_uris: ["nope"] }, { client_name: 1 }]) {
      await http.send("POST", "/api/v1/oauth/register", { body });
    }
    const verifier = "a".repeat(64);
    const authorization = {
      response_type: "code",
      client_id: client.client_id,
      redirect_uri: redirectUri,
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "S256",
      state: "state-1",
    };
    const query = new URLSearchParams(authorization);
    await http.send("GET", `/api/v1/oauth/authorize?${query}`);
    await http.send("GET", `/api/v1/web/oauth/authorize?${query}`, { token });
    await http.send("GET", "/api/v1/web/oauth/authorize", { token });
    await http.send("POST", "/api/v1/web/oauth/authorize", { token, body: {} });
    await http.send("POST", "/api/v1/web/oauth/authorize", {
      token,
      body: { ...authorization, decision: "deny" },
    });
    const { redirectUrl } = await http.sendJson(
      "POST",
      "/api/v1/web/oauth/authorize",
      { token, body: { ...authorization, decision: "approve" } },
    );
    const code = new URL(redirectUrl).searchParams.get("code") ?? "";
    const form = { "content-type": "application/x-www-form-urlencoded" };
    const tokenRequest = {
      grant_type: "authorization_code",
      code,
      client_id: client.client_id,
      redirect_uri: redirectUri,
      code_verifier: verifier,
    };
    await http.send("POST", "/api/v1/oauth/token", {
      raw: "grant_type=password",
      headers: form,
    });
    await http.send("POST", "/api/v1/oauth/token", {
      raw: "grant_type=authorization_code",
      headers: form,
    });
    const tokens = await http.sendJson("POST", "/api/v1/oauth/token", {
      raw: new URLSearchParams(tokenRequest).toString(),
      headers: form,
    });
    await http.send("POST", "/api/v1/oauth/token", {
      raw: new URLSearchParams(tokenRequest).toString(),
      headers: form,
    });
    const bearer = tokens.access_token;
    for (const method of ["OPTIONS", "GET", "DELETE"]) {
      await http.send(method, "/api/v1/mcp");
    }
    const ping = { jsonrpc: "2.0", id: 1, method: "ping" };
    await http.send("POST", "/api/v1/mcp", { body: ping });
    await http.send("POST", "/api/v1/mcp", { bearer: "x", body: ping });
    await http.send("POST", "/api/v1/mcp", { bearer, body: ping });
    await http.send("POST", "/api/v1/mcp", { bearer, body: {} });
    await http.send("POST", "/api/v1/mcp", {
      bearer,
      body: { jsonrpc: "2.0", method: "notifications/initialized" },
    });
    await http.send("POST", "/api/v1/mcp", {
      bearer,
      body: ping,
      headers: { "mcp-protocol-version": "1999-01-01" },
    });
    await http.send("POST", "/api/v1/mcp", {
      bearer,
      body: {
        ...ping,
        method: "tools/call",
        params: {
          name: "chatbot_write",
          arguments: {
            operation: "create_todos",
            input: { todos: [{ name: "Call Bia" }] },
          },
        },
      },
    });
    const connectedApps = "/api/v1/web/oauth/connected-apps";
    await http.send("GET", connectedApps, { token });
    await http.send("DELETE", `${connectedApps}/nope`, { token });
    await http.send("POST", "/api/v1/mcp", { bearer, body: ping });
    await http.send("DELETE", `${connectedApps}/${client.client_id}`, {
      token,
    });
    await http.send("GET", connectedApps, { token });
    await http.send("POST", "/api/v1/mcp", { bearer, body: ping });
    await http.send("POST", "/api/v1/oauth/token", {
      raw: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: tokens.refresh_token,
        client_id: client.client_id,
      }).toString(),
      headers: form,
    });
    expect(http.transcript().replaceAll(code, "<code>")).toMatchSnapshot();
  });

  test("answers WhatsApp and the operator", async () => {
    const http = createHttpRecorder();
    const verify = new URLSearchParams({
      "hub.mode": "subscribe",
      "hub.challenge": "42",
      "hub.verify_token": orquestrator.config.whatsApp.webhookVerifyToken,
    });
    const webhook = "/api/v1/whatsapp/webhook";
    const accepted = await http.send("GET", `${webhook}?${verify}`);
    expect(accepted).toMatchObject({ status: 200, text: "42" });
    await http.send("GET", `${webhook}?hub.mode=subscribe`);
    await http.send("POST", webhook, { raw: "{}" });
    await http.send("GET", "/api/v1/migration");
    await http.send("POST", "/api/v1/migration");
    const status = await http.sendJson("GET", "/api/v1/status");
    expect(Object.keys(status)).toMatchSnapshot("the status fields");
    const [withoutStatus] = http.transcript().split("\n\nGET /api/v1/status");
    expect(withoutStatus).toMatchSnapshot();
  });

  test.each(["3f0c8a52-7d1e-4b6a-9c25-5e8f1a2b3c4d", "a plain token"])(
    "keeps the verify token %s out of the transcript",
    async (token) => {
      const { whatsApp } = orquestrator.config;
      const configured = whatsApp.webhookVerifyToken;
      whatsApp.webhookVerifyToken = token;
      try {
        const http = createHttpRecorder();
        const verify = new URLSearchParams({ "hub.verify_token": token });
        await http.send("GET", `/api/v1/whatsapp/webhook?${verify}`);
        expect(http.transcript().split("\n")[0]).toBe(
          "GET /api/v1/whatsapp/webhook?hub.verify_token=<verify token>",
        );
      } finally {
        whatsApp.webhookVerifyToken = configured;
      }
    },
  );
});
