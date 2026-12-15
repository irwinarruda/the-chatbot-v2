import { index, rootRoute, route } from "@tanstack/virtual-file-routes";
import { routes } from "~/routes";
import { createRouteTemplateMatcher } from "~/server/shared/http/utils/route-template";

describe("createRouteTemplateMatcher", () => {
  const match = createRouteTemplateMatcher(routes);

  test("replaces every path parameter with its name, so no identifier is logged", () => {
    expect(
      match("/api/v1/web/todos/0b6f4a7e-1f43-4c57-9a52-6d2d7d9f8f10"),
    ).toBe("/api/v1/web/todos/$todoId");
    expect(match("/g/a-secret-login-challenge")).toBe("/g/$challenge");
    expect(match("/api/v1/web/kanban/cards/card-1/move")).toBe(
      "/api/v1/web/kanban/cards/$cardId/move",
    );
  });

  test("matches static routes, nested pages and the home page", () => {
    expect(match("/api/v1/whatsapp/webhook")).toBe("/api/v1/whatsapp/webhook");
    expect(match("/todo/some-todo")).toBe("/todo/$todoId");
    expect(match("/chat")).toBe("/chat");
    expect(match("/")).toBe("/");
  });

  test("prefers a static segment over a parameter at the same position", () => {
    const matchLocal = createRouteTemplateMatcher(
      rootRoute("root.tsx", [
        route("/notes/$noteId", "note.tsx"),
        route("/notes/refine", "refine.tsx"),
        route("/chat", [index("chat.tsx")]),
      ]),
    );

    expect(matchLocal("/notes/refine")).toBe("/notes/refine");
    expect(matchLocal("/notes/abc")).toBe("/notes/$noteId");
  });

  test("groups server functions and leaves unknown paths unnamed", () => {
    expect(match("/_serverFn/abc123")).toBe("/_serverFn/$id");
    expect(match("/wp-admin/setup.php")).toBeUndefined();
  });
});
