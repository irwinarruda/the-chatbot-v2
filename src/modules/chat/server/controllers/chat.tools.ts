import { getCurrentDatetime } from "~/modules/chat/contracts/tools/get-current-datetime";
import { replyWithOptions } from "~/modules/chat/contracts/tools/reply-with-options";
import type { ToolRouter } from "~/modules/chat/server/services/tool-router.service";
import { ValidationException } from "~/shared/domain/domain-errors";

const currentTimeZone = "America/Sao_Paulo";
const currentDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: currentTimeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function registerChatTools(tools: ToolRouter, clock: () => Date) {
  tools.handle(getCurrentDatetime, async () => {
    const now = clock();
    return {
      currentDate: currentDateFormatter.format(now),
      currentDateTimeUtc: now.toISOString(),
      timeZone: currentTimeZone,
    };
  });
  tools.handle(replyWithOptions, async () => {
    throw new ValidationException(
      `The options were not sent because ${replyWithOptions.name} was called together with other tools. Call it again alone, after their results.`,
    );
  });
}
