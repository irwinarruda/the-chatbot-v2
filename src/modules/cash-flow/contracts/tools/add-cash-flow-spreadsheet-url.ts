import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const addCashFlowSpreadsheetUrl = defineTool({
  name: "add_cash_flow_spreadsheet_url",
  description:
    "Start linking a Google financial planning spreadsheet to the user, or replacing the linked one. The app can only open a spreadsheet after the user grants access to that file, so this does not link it yet: it returns { message, url }. Send the url to the user and ask them to open it and choose the spreadsheet. Fails if the URL is invalid.",
  inputSchema: z.object({
    url: z.string().min(1).describe("Google Spreadsheet URL"),
  }),
  mutating: false,
  external: { topic: ToolTopic.Finance, risk: ToolRisk.Write },
});
