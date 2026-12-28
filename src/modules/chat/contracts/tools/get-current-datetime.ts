import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";
import { ToolRisk, ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const getCurrentDatetime = defineTool({
  name: "get_current_datetime",
  description: [
    "Return the current date and time for the user's time zone.",
    "Call this first and wait for its result before interpreting a current or relative date or time.",
    "Use it for expressions such as today, tomorrow, next Friday, one month from now, or a date without a year.",
    "Do not use it when the user provides a complete absolute date.",
    "Returns { currentDate, currentDateTimeUtc, timeZone }.",
  ].join("\n"),
  inputSchema: z.object({}).strict(),
  mutating: false,
  external: { topic: ToolTopic.General, risk: ToolRisk.Read },
});
