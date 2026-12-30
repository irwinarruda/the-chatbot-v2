import { useNavigate } from "@tanstack/react-router";
import { CircleAlert, X } from "lucide-react";
import { useEffect } from "react";
import { AppShell } from "~/client/shared/components/terminal/AppShell";
import { Alert, AlertDescription } from "~/client/shared/components/ui/alert";
import { clientErrorMessage } from "~/client/shared/error/ApiError";
import { useDictionary } from "~/client/shared/hooks/useDictionary";
import { useApp } from "~/client/shared/stores/app";
import type { ChatErrorCode } from "~/modules/chat/client/app/entities/ChatErrorCode";
import { ChatComposer } from "./ChatComposer";
import { ChatMessageList } from "./ChatMessageList";
import { TooltipButton } from "./TooltipButton";

export function ChatScreen() {
  const navigate = useNavigate();
  const dictionary = useDictionary();
  const currentUser = useApp((s) => s.currentUser);
  const chatError = useApp((s) => s.chatError);
  const isChatBootstrapping = useApp((s) => s.isChatBootstrapping);
  const clearChatError = useApp((s) => s.clearChatError);
  const resetChat = useApp((s) => s.resetChat);
  const resetRecording = useApp((s) => s.resetRecording);
  const bootstrapChat = useApp((s) => s.bootstrapChat);
  const refreshChat = useApp((s) => s.refreshChat);
  const watchAudioInputs = useApp((s) => s.watchAudioInputs);
  const t = dictionary.chatPage;
  const chatErrorMessages: Record<ChatErrorCode, string> = {
    microphone: t.errorMicrophone,
    sending: t.errorSending,
    unanswered: t.errorUnanswered,
    loading: t.errorLoading,
    loadingOlder: t.errorLoading,
  };
  const chatErrorMessage = clientErrorMessage(chatError, chatErrorMessages);
  let windowTitle = t.windowTitle;
  if (currentUser) windowTitle = `${t.windowTitle} - ${currentUser.name}`;

  useEffect(() => {
    let isCancelled = false;
    void bootstrapChat().then((result) => {
      if (isCancelled) return;
      if (result === "unauthorized") {
        void navigate({ to: "/login", search: { redirect: "/chat" } });
      } else if (result === "not_registered") {
        void navigate({ to: "/not-registered", search: { redirect: "/chat" } });
      }
    });
    return () => {
      isCancelled = true;
      resetRecording();
      resetChat();
    };
  }, []);

  useEffect(() => {
    function onVisibilityChange() {
      if (document.visibilityState === "visible") void refreshChat();
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  useEffect(() => watchAudioInputs(), []);

  if (isChatBootstrapping) {
    return (
      <main className="min-viewport-height flex w-full items-stretch bg-background">
        <div className="viewport-height flex w-full flex-col">
          <div
            role="status"
            aria-live="polite"
            className="flex flex-1 items-center justify-center gap-2 bg-card font-mono text-muted-foreground text-sm"
          >
            <span className="terminal-cursor" aria-hidden="true" />
            <span>{t.loading}</span>
          </div>
        </div>
      </main>
    );
  }

  return (
    <AppShell
      title={windowTitle}
      activePath="/chat"
      layout="fill"
      dictionary={dictionary}
      showLogout
    >
      {chatErrorMessage && (
        <Alert
          variant="destructive"
          className="shrink-0 rounded-none border-x-0 border-t-0 border-b px-4 py-2.5"
        >
          <AlertDescription className="flex items-center justify-between gap-3 text-sm [&_p:not(:last-child)]:mb-0">
            <span className="flex min-w-0 items-center gap-2">
              <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
              <span>{chatErrorMessage}</span>
            </span>
            <TooltipButton
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={clearChatError}
              label={dictionary.common.dismiss}
              className="pointer-fine:size-7 size-11 rounded-md border-0 p-0 text-destructive"
            >
              <X className="size-3.5" />
            </TooltipButton>
          </AlertDescription>
        </Alert>
      )}
      <header className="hidden h-14 shrink-0 items-center gap-2 border-border border-b px-6 lg:flex">
        <h1 className="m-0 font-semibold text-foreground text-sm">
          {dictionary.nav.chat}
        </h1>
        <span className="text-muted-foreground text-xs">{t.syncedHint}</span>
      </header>
      <ChatMessageList composer={<ChatComposer />} />
    </AppShell>
  );
}
