import { describe, expect, test } from "vitest";
import { mockDb, resetMockDb } from "~/client/mock/db";
import { Scenes } from "~/client/mock/scenes";
import { ArtifactViewerResponseDTO } from "~/modules/artifacts/contracts/http/artifact";
import { CashFlowDashboardResponseDTO } from "~/modules/cash-flow/contracts/http/cash-flow";
import { MonthlyExpenseResponseDTO } from "~/modules/cash-flow/contracts/http/monthly-expense";
import { ChatMessagesResponseDTO } from "~/modules/chat/contracts/http/chat";
import { CurrentUserResponseDTO } from "~/modules/identity/contracts/http/identity";
import { KanbanBoardResponseDTO } from "~/modules/kanban/contracts/http/kanban";
import { ConnectedAppsResponseDTO } from "~/modules/mcp/contracts/http/connected-app";
import { NoteResponseDTO } from "~/modules/notes/contracts/http/note";
import { TodoResponseDTO } from "~/modules/todos/contracts/http/todo";
import { routes } from "~/routes";

describe("demo data", () => {
  test("parses through the same contracts the API answers with", () => {
    resetMockDb();
    expect(() => {
      CurrentUserResponseDTO.parse(mockDb.user);
      ChatMessagesResponseDTO.parse(mockDb.chat);
      CashFlowDashboardResponseDTO.parse(mockDb.cashFlow);
      for (const todo of mockDb.todos) TodoResponseDTO.parse(todo);
      KanbanBoardResponseDTO.parse(mockDb.kanban);
      for (const note of mockDb.notes) NoteResponseDTO.parse(note);
      for (const bill of mockDb.monthlyExpenses) {
        MonthlyExpenseResponseDTO.parse(bill);
      }
      for (const artifact of mockDb.artifacts) {
        ArtifactViewerResponseDTO.parse({ artifact });
      }
      ConnectedAppsResponseDTO.parse({ apps: mockDb.connectedApps });
    }).not.toThrow();
  });

  test("every scene opens a page the app routes", () => {
    const pagePaths = (routes.children ?? []).map((child) => {
      if (child.type === "index") return "/";
      return "path" in child ? child.path : undefined;
    });
    const missing = Object.entries(Scenes)
      .filter(([, scene]) => !pagePaths.includes(scene.path))
      .map(([name]) => name);
    expect(missing).toEqual([]);
  });
});
