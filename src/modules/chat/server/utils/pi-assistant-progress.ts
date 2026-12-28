import type { AssistantMessageEvent } from "@earendil-works/pi-ai";
import { replyWithOptions } from "~/modules/chat/contracts/tools/reply-with-options";
import type { AiCompletionProgressDTO } from "~/modules/chat/domain/ai-chat";
import { MessageContentType } from "~/modules/chat/domain/message-content-type";

export function mapPiAssistantProgress(
  event: AssistantMessageEvent,
): AiCompletionProgressDTO | undefined {
  if (event.type === "thinking_delta") {
    return {
      type: "reasoningDelta",
      contentIndex: event.contentIndex,
      delta: event.delta,
    };
  }
  if (
    event.type !== "toolcall_end" ||
    event.toolCall.name === replyWithOptions.name
  ) {
    return undefined;
  }
  return {
    type: "toolCall",
    contentIndex: event.contentIndex,
    call: {
      type: MessageContentType.ToolCall,
      callId: event.toolCall.id,
      name: event.toolCall.name,
      arguments: event.toolCall.arguments,
      thoughtSignature: event.toolCall.thoughtSignature,
    },
  };
}
