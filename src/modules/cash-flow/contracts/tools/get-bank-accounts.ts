import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const getBankAccounts = defineTool({
  name: "get_bank_accounts",
  description: "List bank accounts referenced. Returns { count, banks }.",
  inputSchema: z.object({}),
  mutating: false,
  external: { topic: ToolTopic.Finance, risk: ToolRisk.Read },
});
