import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const createNote = defineTool({
  name: "create_note",
  description: [
    "Create one named personal note for the authenticated user.",
    "Use this for ideas, references, links, durable prose, or anything worth saving that is not a concrete task with a completion lifecycle.",
    "A brief or rough capture may be expanded into clear standard Markdown, but preserve the user's meaning, facts, uncertainty, links, and language. Do not invent details.",
    "Use a concise descriptive name and structure the Markdown for future readability.",
    "Returns { message, note }.",
  ].join("\n"),
  inputSchema: z.object({
    name: z.string().trim().min(1).max(160).describe("Short note name"),
    markdown: z
      .string()
      .describe(
        "The complete note in standard Markdown. Preserve the user's intent and facts while making a rough capture easier to remember and read",
      ),
  }),
  mutating: true,
  external: { topic: ToolTopic.Notes, risk: ToolRisk.Write },
});
