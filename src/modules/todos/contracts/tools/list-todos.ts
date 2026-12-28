import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";
import { TodoStatus } from "~/modules/todos/domain/todo-status";

export const listTodos = defineTool({
  name: "list_todos",
  description:
    "List todos for the user filtered by status. Returns { count, todos }.",
  inputSchema: z.object({
    status: z.enum(TodoStatus).describe("Filter todos by status"),
  }),
  mutating: false,
  external: { topic: ToolTopic.Todos, risk: ToolRisk.Read },
});
