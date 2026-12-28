import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const getLastTransaction = defineTool({
  name: "get_last_transaction",
  description:
    "Get the most recently appended transaction. Returns { transaction? }.",
  inputSchema: z.object({}),
  mutating: false,
  external: { topic: ToolTopic.Finance, risk: ToolRisk.Read },
});
