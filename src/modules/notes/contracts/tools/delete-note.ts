import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const deleteNote = defineTool({
  name: "delete_note",
  description:
    "Permanently delete one note by the exact ID returned by list_notes. Returns { message }.",
  inputSchema: z.object({
    note_id: z.string().uuid().describe("Exact note ID returned by list_notes"),
  }),
  mutating: true,
  external: {
    topic: ToolTopic.Notes,
    risk: ToolRisk.Destructive,
    isExternalOnly: true,
  },
});
