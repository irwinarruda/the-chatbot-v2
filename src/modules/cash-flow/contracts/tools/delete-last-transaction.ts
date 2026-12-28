import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const deleteLastTransaction = defineTool({
  name: "delete_last_transaction",
  description:
    "Delete the last (most recent) transaction. Returns { message }.",
  inputSchema: z.object({}),
  mutating: true,
  external: { topic: ToolTopic.Finance, risk: ToolRisk.Destructive },
});
