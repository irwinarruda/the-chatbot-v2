import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const updateNote = defineTool({
  name: "update_note",
  description: [
    "Rename one note or replace its whole Markdown body.",
    "Use the exact ID returned by list_notes. Read the note first and send the complete new body, because markdown replaces everything.",
    "Prefer append_to_note when the user only wants to add information.",
    "Returns { message, note }.",
  ].join("\n"),
  inputSchema: z
    .object({
      note_id: z
        .string()
        .uuid()
        .describe("Exact note ID returned by list_notes"),
      name: z.string().trim().min(1).describe("New note name").optional(),
      markdown: z
        .string()
        .describe(
          "Complete new Markdown body. It replaces the whole existing body",
        )
        .optional(),
    })
    .refine(
      (input) => input.name !== undefined || input.markdown !== undefined,
      "Send name, markdown or both",
    ),
  mutating: true,
  external: {
    topic: ToolTopic.Notes,
    risk: ToolRisk.Write,
    isExternalOnly: true,
  },
});
