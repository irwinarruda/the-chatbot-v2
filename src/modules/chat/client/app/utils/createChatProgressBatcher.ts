import type { ChatProgress } from "~/modules/chat/client/app/entities/ChatProgress";
import type { ChatResponseProgressEventDTO } from "~/modules/chat/contracts/http/chat";
import { reduceChatProgress } from "./reduceChatProgress";

const progressFrameMs = 16;

export interface ChatProgressBatcher {
  push: (event: ChatResponseProgressEventDTO) => void;
  cancel: () => void;
}

export function createChatProgressBatcher(
  onFlush: (progress: ChatProgress) => void,
): ChatProgressBatcher {
  let progress: ChatProgress | undefined;
  let pendingEvents: ChatResponseProgressEventDTO[] = [];
  let flushTimer: ReturnType<typeof setTimeout> | undefined;

  function flush() {
    flushTimer = undefined;
    if (pendingEvents.length === 0) return;
    const events = pendingEvents;
    pendingEvents = [];
    progress = reduceChatProgress(progress, events);
    onFlush(progress);
  }

  return {
    push(event) {
      pendingEvents.push(event);
      if (flushTimer !== undefined) return;
      flushTimer = setTimeout(flush, progressFrameMs);
    },
    cancel() {
      clearTimeout(flushTimer);
      flushTimer = undefined;
      pendingEvents = [];
      progress = undefined;
    },
  };
}
