import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";
import { TodoStatus } from "~/modules/todos/domain/todo-status";

export const createTodos = defineTool({
  name: "create_todos",
  description: [
    "Create one or more todos for the authenticated user.",
    "Use this only for actionable tasks the user intends to complete, especially when a date or deadline is involved.",
    "Use create_note instead for ideas, references, links, durable prose, or information saved without a concrete action.",
    "One message may contain multiple todos. Extract each actionable item.",
    "Prefer one call with multiple todo objects when there is more than one.",
    "Use a short, clear, action-oriented name.",
    "Add description only when important details would be lost from the name.",
    "Set dueDate only when the user explicitly gives or clearly implies a date.",
    "Do not create todos for casual conversation unless the intent to save an action is clear.",
    "Returns { message, todos }.",
  ].join("\n"),
  inputSchema: z.object({
    todos: z
      .array(
        z.object({
          name: z.string().min(1).describe("Short actionable todo title"),
          description: z
            .string()
            .describe(
              "Optional detail. Leave empty when the title captures the whole request",
            )
            .optional(),
          dueDate: z.iso
            .date()
            .describe(
              "Optional ISO-8601 due date. Omit when the user does not provide a due date",
            )
            .optional(),
          status: z
            .enum(TodoStatus)
            .describe("Initial todo status, normally Pending"),
        }),
      )
      .min(1)
      .describe("Todos extracted from the user message or recent context"),
  }),
  mutating: true,
  external: { topic: ToolTopic.Todos, risk: ToolRisk.Write },
});
