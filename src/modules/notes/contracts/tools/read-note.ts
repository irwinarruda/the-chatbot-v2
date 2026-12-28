import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const readNote = defineTool({
  name: "read_note",
  description: [
    "Read one complete note using the exact ID returned by list_notes.",
    "The stored body is standard Markdown. Present it faithfully in the formatting supported by the current chat channel without changing its meaning.",
    "Returns { note }.",
  ].join("\n"),
  inputSchema: z.object({
    note_id: z.string().uuid().describe("Exact note ID returned by list_notes"),
  }),
  mutating: false,
  external: { topic: ToolTopic.Notes, risk: ToolRisk.Read },
});
