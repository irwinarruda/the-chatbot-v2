import { index, rootRoute, route } from "@tanstack/virtual-file-routes";

export const routes = rootRoute("client/routes/__root.tsx", [
  index("modules/home/client/routes/index.tsx"),
  route("/privacy", "client/routes/privacy.tsx"),
  route("/login", "modules/identity/client/routes/login.tsx"),
  route("/oauth/authorize", "modules/mcp/client/routes/oauth-authorize.tsx"),
  route("/connected-apps", "modules/mcp/client/routes/connected-apps.tsx"),
  route("/not-registered", "modules/identity/client/routes/not-registered.tsx"),
  route("/chat", [index("modules/chat/client/routes/chat/index.tsx")]),
  route("/todo", "modules/todos/client/routes/todo.tsx", [
    index("modules/todos/client/routes/todo/index.tsx"),
    route("/$todoId", "modules/todos/client/routes/todo/$todoId.tsx"),
  ]),
  route("/kanban", "modules/kanban/client/routes/kanban.tsx", [
    index("modules/kanban/client/routes/kanban/index.tsx"),
    route("/$cardId", "modules/kanban/client/routes/kanban/$cardId.tsx"),
  ]),
  route("/notes", "modules/notes/client/routes/notes.tsx", [
    index("modules/notes/client/routes/notes/index.tsx"),
    route("/$noteId", "modules/notes/client/routes/notes/$noteId.tsx"),
  ]),
  route("/artifacts", "modules/artifacts/client/routes/artifacts.tsx"),
  route("/a/$artifactId", "modules/artifacts/client/routes/a/$artifactId.tsx"),
  route("/cash-flow", "modules/cash-flow/client/routes/cash-flow.tsx"),
  route(
    "/cash-flow/connect",
    "modules/cash-flow/client/routes/cash-flow-connect.tsx",
  ),
  route("/bills", "modules/cash-flow/client/routes/bills.tsx"),
  route("/google", [
    route(
      "/already-signed-in",
      "modules/identity/client/routes/google/already-signed-in.tsx",
    ),
    route("/thank-you", "modules/identity/client/routes/google/thank-you.tsx"),
  ]),
  route(
    "/api/v1/status",
    "modules/system/server/controllers/status.controller.ts",
  ),
  route(
    "/api/v1/migration",
    "modules/system/server/controllers/migration.controller.ts",
  ),
  route(
    "/api/v1/whatsapp/webhook",
    "modules/chat/server/controllers/whatsapp-webhook.controller.ts",
  ),
  route(
    "/g/$challenge",
    "modules/identity/server/controllers/google-login.controller.ts",
  ),
  route(
    "/api/v1/google/redirect",
    "modules/accounts/server/controllers/google-redirect.controller.ts",
  ),
  route(
    "/api/v1/web/auth/login",
    "modules/identity/server/controllers/web-auth-login.controller.ts",
  ),
  route(
    "/api/v1/web/auth/logout",
    "modules/identity/server/controllers/web-auth-logout.controller.ts",
  ),
  route(
    "/api/v1/web/auth/me",
    "modules/identity/server/controllers/web-auth-me.controller.ts",
  ),
  route(
    "/api/v1/web/auth/redirect",
    "modules/accounts/server/controllers/web-auth-redirect.controller.ts",
  ),
  route(
    "/api/v1/web/messages",
    "modules/chat/server/controllers/web-messages.controller.ts",
  ),
  route(
    "/api/v1/web/audio",
    "modules/chat/server/controllers/web-audio.controller.ts",
  ),
  route(
    "/api/v1/web/cash-flow",
    "modules/cash-flow/server/controllers/web-cash-flow.controller.ts",
  ),
  route(
    "/api/v1/web/cash-flow/spreadsheet",
    "modules/cash-flow/server/controllers/web-cash-flow-spreadsheet.controller.ts",
  ),
  route(
    "/api/v1/web/cash-flow/transactions",
    "modules/cash-flow/server/controllers/web-cash-flow-transactions.controller.ts",
  ),
  route(
    "/api/v1/web/cash-flow/transactions/$position",
    "modules/cash-flow/server/controllers/web-cash-flow-transaction.controller.ts",
  ),
  route(
    "/api/v1/web/cash-flow/sync",
    "modules/cash-flow/server/controllers/web-cash-flow-sync.controller.ts",
  ),
  route(
    "/api/v1/web/cash-flow/transfers",
    "modules/cash-flow/server/controllers/web-cash-flow-transfers.controller.ts",
  ),
  route(
    "/api/v1/web/cash-flow/transfers/$transferId",
    "modules/cash-flow/server/controllers/web-cash-flow-transfer.controller.ts",
  ),
  route(
    "/api/v1/web/monthly-expenses/$expenseId/bank-payment",
    "modules/cash-flow/server/controllers/web-monthly-expense-bank-payment.controller.ts",
  ),
  route(
    "/api/v1/web/todos",
    "modules/todos/server/controllers/web-todos.controller.ts",
  ),
  route(
    "/api/v1/web/todos/$todoId",
    "modules/todos/server/controllers/web-todo.controller.ts",
  ),
  route(
    "/api/v1/web/kanban",
    "modules/kanban/server/controllers/web-kanban.controller.ts",
  ),
  route(
    "/api/v1/web/kanban/columns",
    "modules/kanban/server/controllers/web-kanban-columns.controller.ts",
  ),
  route(
    "/api/v1/web/kanban/columns/reorder",
    "modules/kanban/server/controllers/web-kanban-columns-reorder.controller.ts",
  ),
  route(
    "/api/v1/web/kanban/columns/$columnId",
    "modules/kanban/server/controllers/web-kanban-column.controller.ts",
  ),
  route(
    "/api/v1/web/kanban/tags",
    "modules/kanban/server/controllers/web-kanban-tags.controller.ts",
  ),
  route(
    "/api/v1/web/kanban/tags/$tagId",
    "modules/kanban/server/controllers/web-kanban-tag.controller.ts",
  ),
  route(
    "/api/v1/web/kanban/cards",
    "modules/kanban/server/controllers/web-kanban-cards.controller.ts",
  ),
  route(
    "/api/v1/web/kanban/cards/$cardId",
    "modules/kanban/server/controllers/web-kanban-card.controller.ts",
  ),
  route(
    "/api/v1/web/kanban/cards/$cardId/move",
    "modules/kanban/server/controllers/web-kanban-card-move.controller.ts",
  ),
  route(
    "/api/v1/web/notes",
    "modules/notes/server/controllers/web-notes.controller.ts",
  ),
  route(
    "/api/v1/web/notes/refine",
    "modules/notes/server/controllers/web-note-refinement.controller.ts",
  ),
  route(
    "/api/v1/web/notes/$noteId",
    "modules/notes/server/controllers/web-note.controller.ts",
  ),
  route(
    "/api/v1/artifacts",
    "modules/artifacts/server/controllers/artifacts.controller.ts",
  ),
  route(
    "/api/v1/artifacts/$artifactId",
    "modules/artifacts/server/controllers/artifact.controller.ts",
  ),
  route(
    "/api/v1/web/artifacts",
    "modules/artifacts/server/controllers/web-artifacts.controller.ts",
  ),
  route(
    "/api/v1/web/artifacts/token",
    "modules/artifacts/server/controllers/web-artifact-token.controller.ts",
  ),
  route(
    "/api/v1/web/artifacts/$artifactId",
    "modules/artifacts/server/controllers/web-artifact.controller.ts",
  ),
  route(
    "/api/v1/web/monthly-expenses",
    "modules/cash-flow/server/controllers/web-monthly-expenses.controller.ts",
  ),
  route(
    "/api/v1/web/monthly-expenses/$expenseId",
    "modules/cash-flow/server/controllers/web-monthly-expense.controller.ts",
  ),
  route(
    "/api/v1/web/monthly-expenses/$expenseId/payment",
    "modules/cash-flow/server/controllers/web-monthly-expense-payment.controller.ts",
  ),
  route(
    "/.well-known/oauth-protected-resource",
    "modules/mcp/server/controllers/oauth-protected-resource.controller.ts",
  ),
  route(
    "/.well-known/oauth-protected-resource/api/v1/mcp",
    "modules/mcp/server/controllers/mcp-oauth-protected-resource.controller.ts",
  ),
  route(
    "/.well-known/oauth-authorization-server",
    "modules/mcp/server/controllers/oauth-authorization-server.controller.ts",
  ),
  route("/api/v1/mcp", "modules/mcp/server/controllers/mcp.controller.ts"),
  route(
    "/api/v1/oauth/register",
    "modules/mcp/server/controllers/oauth-register.controller.ts",
  ),
  route(
    "/api/v1/oauth/authorize",
    "modules/mcp/server/controllers/oauth-authorize.controller.ts",
  ),
  route(
    "/api/v1/oauth/token",
    "modules/mcp/server/controllers/oauth-token.controller.ts",
  ),
  route(
    "/api/v1/web/oauth/authorize",
    "modules/mcp/server/controllers/web-oauth-authorize.controller.ts",
  ),
  route(
    "/api/v1/web/oauth/connected-apps",
    "modules/mcp/server/controllers/web-connected-apps.controller.ts",
  ),
  route(
    "/api/v1/web/oauth/connected-apps/$clientId",
    "modules/mcp/server/controllers/web-connected-app.controller.ts",
  ),
]);

export default routes;
