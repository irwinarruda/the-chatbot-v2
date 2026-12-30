import { useVirtualizer } from "@tanstack/react-virtual";
import { ArrowDown, LoaderCircle, MessageSquare } from "lucide-react";
import { type CSSProperties, type ReactNode, useCallback, useRef } from "react";
import { Button } from "~/client/shared/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from "~/client/shared/components/ui/empty";
import { usePrefs } from "~/client/shared/hooks/usePrefs";
import { getDictionary } from "~/client/shared/i18n/dictionary";
import { useApp } from "~/client/shared/stores/app";
import { ChatErrorCode } from "~/modules/chat/client/app/entities/ChatErrorCode";
import type { ChatMessageDTO } from "~/modules/chat/contracts/http/chat";
import { ChatMessage } from "./ChatMessage";
import { ChatResponseProgress } from "./ChatResponseProgress";
import { TooltipButton } from "./TooltipButton";
import { useStickToBottom } from "./useStickToBottom";

const olderMessagesRowHeight = 56;
const olderMessagesPreloadScreens = 2;
const neverStickToEndOnResize = -1;

export function ChatMessageList({ composer }: { composer: ReactNode }) {
  "use no memo";
  const prefs = usePrefs();
  const chatMessages = useApp((s) => s.chatMessages);
  const chatResponseProgress = useApp((s) => s.chatResponseProgress);
  const isChatSubmitting = useApp((s) => s.isChatSubmitting);
  const hasOlderChatMessages = useApp((s) => s.hasOlderChatMessages);
  const isLoadingOlderChatMessages = useApp(
    (s) => s.isLoadingOlderChatMessages,
  );
  const hasLoadedOlderChatMessages = useApp(
    (s) => s.hasLoadedOlderChatMessages,
  );
  const hasOlderPageFailed = useApp(
    (s) => s.chatError === ChatErrorCode.LoadingOlder,
  );
  const loadOlderChatMessages = useApp((s) => s.loadOlderChatMessages);
  const sendButtonReply = useApp((s) => s.sendButtonReply);
  const { chatPage: t } = getDictionary(prefs.locale);
  const messagesRef = useRef<HTMLElement>(null);
  const lastScrollTopRef = useRef(0);
  const isAssistantResponding =
    isChatSubmitting && chatMessages.at(-1)?.userType === "user";
  let chatItemCount = chatMessages.length;
  if (isAssistantResponding) chatItemCount += 1;
  const getChatItemKey = useCallback(
    (index: number) => chatMessages[index]?.id ?? "assistant-progress",
    [chatMessages],
  );
  const virtualizer = useVirtualizer({
    count: chatItemCount,
    getScrollElement: () => messagesRef.current,
    getItemKey: getChatItemKey,
    anchorTo: "end",
    scrollEndThreshold: neverStickToEndOnResize,
    paddingStart: hasOlderChatMessages ? olderMessagesRowHeight : 0,
    estimateSize: (index) => estimateItemHeight(chatMessages[index]),
    overscan: 5,
  });
  const {
    composerRef,
    isScrolledUp,
    measureAssistantProgress,
    scrollToBottom,
    updateNearBottom,
  } = useStickToBottom({
    isAssistantResponding,
    lastChatItemIndex: chatItemCount - 1,
    virtualizer,
  });
  const keepFocusInMessages = useCallback((button: HTMLButtonElement) => {
    return () => {
      if (document.activeElement !== button) return;
      messagesRef.current?.focus({ preventScroll: true });
    };
  }, []);
  const olderMessagesLabel = isLoadingOlderChatMessages
    ? t.loadingOlderMessages
    : t.loadOlderMessages;
  let olderMessagesStatus = "";
  if (isLoadingOlderChatMessages) olderMessagesStatus = t.loadingOlderMessages;
  if (hasLoadedOlderChatMessages) olderMessagesStatus = t.loadedOlderMessages;

  function onScroll() {
    const messages = messagesRef.current;
    if (!messages) return;
    updateNearBottom(messages);
    const isScrollingUp = messages.scrollTop < lastScrollTopRef.current;
    lastScrollTopRef.current = messages.scrollTop;
    const isNearTop =
      messages.scrollTop < messages.clientHeight * olderMessagesPreloadScreens;
    if (isScrollingUp && isNearTop && !hasOlderPageFailed) {
      void loadOlderChatMessages();
    }
  }

  return (
    <>
      <section
        ref={messagesRef}
        aria-label={t.messagesLabel}
        tabIndex={-1}
        onScroll={onScroll}
        className="chat-scroll-fade relative flex-1 overflow-y-auto overscroll-y-contain px-[max(0.75rem,env(safe-area-inset-left))] pt-4 pb-10 pr-[max(0.75rem,env(safe-area-inset-right))] sm:px-5 sm:pt-6"
      >
        {chatMessages.length === 0 ? (
          <EmptyChat label={t.emptyState} />
        ) : (
          <div
            className="mx-auto w-full max-w-2xl"
            style={{
              height: virtualizer.getTotalSize(),
              width: "100%",
              position: "relative",
            }}
          >
            <span role="status" className="sr-only">
              {olderMessagesStatus}
            </span>
            {hasOlderChatMessages && (
              <div className="absolute inset-x-0 top-0 flex justify-center">
                <Button
                  ref={keepFocusInMessages}
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-busy={isLoadingOlderChatMessages}
                  onClick={() => void loadOlderChatMessages()}
                  className="text-muted-foreground"
                >
                  {isLoadingOlderChatMessages && (
                    <LoaderCircle
                      aria-hidden="true"
                      className="motion-safe:animate-spin"
                    />
                  )}
                  {olderMessagesLabel}
                </Button>
              </div>
            )}
            {virtualizer.getVirtualItems().map((virtualItem) => {
              if (virtualItem.index === chatMessages.length) {
                return (
                  <div
                    key="assistant-progress"
                    ref={measureAssistantProgress}
                    data-index={virtualItem.index}
                    style={chatItemStyle(virtualItem.start)}
                  >
                    <ChatResponseProgress
                      progress={chatResponseProgress}
                      respondingLabel={t.responding}
                      respondingElapsedLabel={t.respondingElapsed}
                      labels={t}
                    />
                  </div>
                );
              }
              const message = chatMessages[virtualItem.index];
              const previousMessage = chatMessages[virtualItem.index - 1];
              const dayLabel = getChatDayLabel(
                message.createdAt,
                previousMessage?.createdAt,
                prefs.locale,
              );
              return (
                <div
                  key={message.id}
                  ref={virtualizer.measureElement}
                  data-index={virtualItem.index}
                  style={chatItemStyle(virtualItem.start)}
                >
                  <div className="pb-2">
                    <ChatMessage
                      copiedLabel={t.copiedAction}
                      copyLabel={t.copyAction}
                      dayLabel={dayLabel}
                      message={message}
                      locale={prefs.locale}
                      isSending={isChatSubmitting}
                      youLabel={t.you}
                      botLabel={t.bot}
                      showMoreLabel={t.showMoreTranscript}
                      showLessLabel={t.showLessTranscript}
                      activityLabels={t}
                      onButtonReply={sendButtonReply}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      <div
        ref={composerRef}
        className="relative shrink-0 bg-background px-[max(0.75rem,env(safe-area-inset-left))] pt-2.5 pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5 sm:pt-3 sm:pb-4"
      >
        {isScrolledUp && chatMessages.length > 0 && (
          <div className="pointer-events-none absolute right-[max(1rem,env(safe-area-inset-right))] bottom-full z-10 mb-4 sm:right-auto sm:left-1/2 sm:flex sm:w-full sm:max-w-2xl sm:-translate-x-1/2 sm:justify-end">
            <TooltipButton
              type="button"
              onClick={scrollToBottom}
              label={t.scrollToLatest}
              variant="outline"
              size="icon"
              className="pointer-events-auto rounded-full border-border bg-muted/95 p-0 text-muted-foreground shadow-lg shadow-scrim/15 backdrop-blur-sm hover:border-brand/35 hover:bg-brand-soft hover:text-brand-text"
            >
              <ArrowDown className="size-4" />
            </TooltipButton>
          </div>
        )}
        {composer}
      </div>
    </>
  );
}

function EmptyChat({ label }: { label: string }) {
  return (
    <Empty className="h-full rounded-none border-0 px-4 py-10">
      <EmptyHeader>
        <EmptyMedia
          variant="icon"
          className="size-10 border border-brand/20 bg-brand-soft text-brand-text"
        >
          <MessageSquare className="size-4" aria-hidden="true" />
        </EmptyMedia>
        <EmptyDescription className="m-0 text-base text-muted-foreground leading-7">
          <span
            aria-hidden="true"
            className="mr-1 font-mono font-semibold text-brand-text"
          >
            $
          </span>
          {label}
          <span className="terminal-cursor" aria-hidden="true" />
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

function estimateItemHeight(message?: ChatMessageDTO) {
  if (!message) return 180;
  if (message.type === "audio" && message.mediaUrl) return 90;
  if (
    message.type === "interactive" &&
    message.userType === "bot" &&
    message.buttonReplyOptions
  ) {
    return 120;
  }
  return 60;
}

function chatItemStyle(start: number): CSSProperties {
  return {
    position: "absolute",
    top: 0,
    left: 0,
    width: "100%",
    transform: `translateY(${start}px)`,
  };
}

function getChatDayLabel(
  createdAt: string,
  previousCreatedAt: string | undefined,
  locale: string,
): string | undefined {
  const day = new Date(createdAt).toDateString();
  if (previousCreatedAt && new Date(previousCreatedAt).toDateString() === day)
    return undefined;
  return new Date(createdAt).toLocaleDateString(locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}
