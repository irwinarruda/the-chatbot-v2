import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";
import { TodoStatus } from "~/modules/todos/domain/todo-status";

export const updateTodo = defineTool({
  name: "update_todo",
  description: [
    "Change one todo: rename it, change its description, set or clear its due date, or complete or reopen it.",
    "Use the exact ID returned by list_todos. Send only the fields that change.",
    "Returns { message, todo }.",
  ].join("\n"),
  inputSchema: z
    .object({
      todo_id: z
        .string()
        .uuid()
        .describe("Exact todo ID returned by list_todos"),
      name: z.string().trim().min(1).describe("New todo title").optional(),
      description: z
        .string()
        .describe("New description. Send an empty string to clear it")
        .optional(),
      due_date: z.iso.date().describe("New ISO-8601 due date").optional(),
      clear_due_date: z
        .boolean()
        .describe("Set true to remove the due date")
        .optional(),
      status: z
        .enum(TodoStatus)
        .describe("Completed to finish the todo, Pending to reopen it")
        .optional(),
    })
    .refine(
      (input) =>
        input.name !== undefined ||
        input.description !== undefined ||
        input.due_date !== undefined ||
        input.clear_due_date === true ||
        input.status !== undefined,
      "Send at least one field to change",
    )
    .refine(
      (input) => !(input.due_date && input.clear_due_date),
      "Send due_date or clear_due_date, not both",
    ),
  mutating: true,
  external: {
    topic: ToolTopic.Todos,
    risk: ToolRisk.Write,
    isExternalOnly: true,
  },
});
