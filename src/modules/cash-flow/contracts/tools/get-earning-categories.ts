import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const getEarningCategories = defineTool({
  name: "get_earning_categories",
  description: "List earning categories. Returns { count, categories }.",
  inputSchema: z.object({}),
  mutating: false,
  external: { topic: ToolTopic.Finance, risk: ToolRisk.Read },
});
