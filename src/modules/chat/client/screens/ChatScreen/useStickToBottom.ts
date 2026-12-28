import type { Virtualizer } from "@tanstack/react-virtual";
import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "~/client/shared/stores/app";

export function useStickToBottom({
  isAssistantResponding,
  lastChatItemIndex,
  virtualizer,
}: {
  isAssistantResponding: boolean;
  lastChatItemIndex: number;
  virtualizer: Virtualizer<HTMLElement, Element>;
}) {
  const messageCount = useApp((s) => s.chatMessages.length);
  const chatResponseProgress = useApp((s) => s.chatResponseProgress);
  const composerRef = useRef<HTMLDivElement>(null);
  const assistantProgressRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);
  const [isScrolledUp, setIsScrolledUp] = useState(false);
  const measureAssistantProgress = useCallback(
    (element: HTMLDivElement | null) => {
      assistantProgressRef.current = element;
      virtualizer.measureElement(element);
    },
    [virtualizer],
  );

  function updateNearBottom(messages: HTMLElement) {
    const isNearBottom =
      messages.scrollHeight - messages.scrollTop - messages.clientHeight < 100;
    isNearBottomRef.current = isNearBottom;
    setIsScrolledUp(!isNearBottom);
  }

  function scrollToBottom() {
    isNearBottomRef.current = true;
    setIsScrolledUp(false);
    virtualizer.scrollToIndex(lastChatItemIndex, { align: "end" });
  }

  useEffect(() => {
    if (isNearBottomRef.current && messageCount > 0) {
      virtualizer.scrollToIndex(lastChatItemIndex, { align: "end" });
    }
  }, [messageCount, lastChatItemIndex, virtualizer]);

  useEffect(() => {
    if (!isNearBottomRef.current || !isAssistantResponding) return;
    const animationFrame = requestAnimationFrame(() => {
      if (assistantProgressRef.current) {
        virtualizer.measureElement(assistantProgressRef.current);
      }
      virtualizer.scrollToIndex(lastChatItemIndex, { align: "end" });
    });
    return () => cancelAnimationFrame(animationFrame);
  }, [
    chatResponseProgress,
    isAssistantResponding,
    lastChatItemIndex,
    virtualizer,
  ]);

  useEffect(() => {
    const composer = composerRef.current;
    if (!composer || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (isNearBottomRef.current && messageCount > 0) {
        requestAnimationFrame(() => {
          virtualizer.scrollToIndex(lastChatItemIndex, { align: "end" });
        });
      }
    });
    observer.observe(composer);
    return () => observer.disconnect();
  }, [messageCount, lastChatItemIndex, virtualizer]);

  return {
    composerRef,
    isScrolledUp,
    measureAssistantProgress,
    scrollToBottom,
    updateNearBottom,
  };
}
