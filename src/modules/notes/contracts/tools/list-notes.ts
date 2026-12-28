import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const listNotes = defineTool({
  name: "list_notes",
  description: [
    "List the user's notes, optionally filtered by a search term.",
    "Use this to find the exact note ID before reading or appending to a note.",
    "Returns metadata and short previews, not full note bodies.",
  ].join("\n"),
  inputSchema: z.object({
    search: z
      .string()
      .trim()
      .min(1)
      .describe("Optional search across note names and Markdown content")
      .optional(),
  }),
  mutating: false,
  external: { topic: ToolTopic.Notes, risk: ToolRisk.Read },
});
