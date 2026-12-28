import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const deleteTodo = defineTool({
  name: "delete_todo",
  description:
    "Permanently delete one todo by the exact ID returned by list_todos. Returns { message }.",
  inputSchema: z.object({
    todo_id: z.string().uuid().describe("Exact todo ID returned by list_todos"),
  }),
  mutating: true,
  external: {
    topic: ToolTopic.Todos,
    risk: ToolRisk.Destructive,
    isExternalOnly: true,
  },
});
