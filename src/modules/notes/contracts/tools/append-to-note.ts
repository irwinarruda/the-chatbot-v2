import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const appendToNote = defineTool({
  name: "append_to_note",
  description: [
    "Append standard Markdown to the bottom of one existing note.",
    "Use the exact ID returned by list_notes.",
    "This operation never rewrites or reformats the existing note. Preserve the user's intent and append only the requested information.",
    "Because it is additive and preserves existing content, execute it immediately when the user asks; do not ask for destructive-action confirmation.",
    "Returns { message, note }.",
  ].join("\n"),
  inputSchema: z.object({
    note_id: z.string().uuid().describe("Exact note ID returned by list_notes"),
    markdown: z
      .string()
      .refine((value) => value.trim().length > 0, "Markdown is required")
      .describe(
        "Standard Markdown to append without rewriting the existing note",
      ),
  }),
  mutating: true,
  external: { topic: ToolTopic.Notes, risk: ToolRisk.Write },
});
