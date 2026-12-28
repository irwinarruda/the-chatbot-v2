import { compute } from "~/client/libs/zustand/computed";
import { container } from "~/client/shared/container";
import { type ApiError, clientError } from "~/client/shared/error/ApiError";
import type { ServiceCreator } from "~/client/shared/stores/app";
import type { ChatProgress } from "~/modules/chat/client/app/entities/ChatProgress";
import type { ChatProgressListener } from "~/modules/chat/client/app/repositories/IChatRepository";
import {
  type ChatProgressBatcher,
  createChatProgressBatcher,
} from "~/modules/chat/client/app/utils/createChatProgressBatcher";
import type {
  AiModelSelectionResponseDTO,
  ChatMessageDTO,
  WebChatDTO,
} from "~/modules/chat/contracts/http/chat";
import { ReasoningEffort } from "~/modules/chat/domain/reasoning-effort";

export const ChatErrorCode = {
  Loading: "loading",
  LoadingOlder: "loadingOlder",
  Sending: "sending",
  Unanswered: "unanswered",
  Microphone: "microphone",
} as const;
export type ChatErrorCode = ValueOf<typeof ChatErrorCode>;

type ChatMessageContent = Omit<ChatMessageDTO, "id" | "userType" | "createdAt">;

type ChatSend = (
  clientMessageId: string,
  onProgress: ChatProgressListener,
) => Promise<WebChatDTO | undefined>;

type ChatSnapshot = WebChatDTO & { newestPageSequence?: number };

const answerPollMs = 3_000;
const answerDeadlineMs = 300_000;

const idleChatState = {
  chatId: undefined,
  chatMessages: [],
  olderChatCursor: undefined,
  newestPageSequence: undefined,
  chatInput: "",
  chatResponseProgress: undefined,
  currentModel: undefined,
  availableModels: [],
  reasoningEffort: ReasoningEffort.Off,
  supportedReasoningEfforts: [ReasoningEffort.Off],
  chatError: undefined,
  isChatBootstrapping: false,
  isChatSubmitting: false,
  isLoadingOlderChatMessages: false,
  hasLoadedOlderChatMessages: false,
};

export type ChatService = {
  chatId?: string;
  chatMessages: ChatMessageDTO[];
  olderChatCursor?: number;
  newestPageSequence?: number;
  chatInput: string;
  chatResponseProgress?: ChatProgress;
  currentModel?: AiModelSelectionResponseDTO;
  availableModels: AiModelSelectionResponseDTO[];
  reasoningEffort: ReasoningEffort;
  supportedReasoningEfforts: ReasoningEffort[];
  chatError?: ChatErrorCode | ApiError;

  isChatBootstrapping: boolean;
  isChatSubmitting: boolean;
  isLoadingOlderChatMessages: boolean;
  hasLoadedOlderChatMessages: boolean;

  canSendChatInput: boolean;
  hasOlderChatMessages: boolean;

  setChatInput: (input: string) => void;
  clearChatError: () => void;
  bootstrapChat: () => Promise<
    "ok" | "error" | "unauthorized" | "not_registered"
  >;
  refreshChat: () => Promise<void>;
  loadOlderChatMessages: () => Promise<void>;
  sendChatInput: () => Promise<void>;
  setModel: (model: AiModelSelectionResponseDTO) => Promise<void>;
  setReasoningEffort: (effort: ReasoningEffort) => Promise<void>;
  sendChatAudio: (blob: Blob, url: string) => Promise<void>;
  sendButtonReply: (buttonReply: string) => Promise<void>;
  resetChat: () => void;
  invalidateChatRequests: () => void;
};

type ChatPages = Pick<
  ChatService,
  "chatId" | "chatMessages" | "olderChatCursor" | "newestPageSequence"
>;

export const createChatService: ServiceCreator<ChatService> = (set, get) => {
  let generation = 0;
  let olderPageRequest = 0;
  let isRefreshing = false;
  const progressBatchers = new Set<ChatProgressBatcher>();
  function applyChatSnapshot(chat: ChatSnapshot) {
    set((state) => ({
      ...mergeSnapshot(state, chat),
      chatResponseProgress: undefined,
      currentModel: chat.currentModel,
      availableModels: chat.availableModels,
      reasoningEffort: chat.reasoningEffort,
      supportedReasoningEfforts: chat.supportedReasoningEfforts,
    }));
  }
  async function readUntilLoadedMessages(
    chat: WebChatDTO,
  ): Promise<ChatSnapshot> {
    try {
      const repository = container.get("IChatRepository");
      const { chatId, newestPageSequence } = get();
      const newestLoaded =
        chat.chatId === chatId ? newestPageSequence : undefined;
      let { messages, olderCursor } = chat;
      while (
        newestLoaded !== undefined &&
        olderCursor !== undefined &&
        olderCursor > newestLoaded
      ) {
        const older = await repository.getChat(olderCursor);
        if (older.chatId !== chat.chatId) return chat;
        messages = mergeMessages(messages, older.messages);
        olderCursor = older.olderCursor;
      }
      return {
        ...chat,
        messages,
        olderCursor,
        newestPageSequence: newestSequence(chat.messages),
      };
    } catch {
      return chat;
    }
  }
  async function readReachableChat() {
    try {
      const chat = await container.get("IChatRepository").getChat();
      return await readUntilLoadedMessages(chat);
    } catch {
      return undefined;
    }
  }
  async function submitMessage(
    content: ChatMessageContent,
    send: ChatSend,
    draft?: string,
  ) {
    const { isChatSubmitting, invalidateChatRequests } = get();
    if (isChatSubmitting) return;
    invalidateChatRequests();
    const request = generation;
    const optimistic: ChatMessageDTO = {
      ...content,
      id: crypto.randomUUID(),
      userType: "user",
      createdAt: new Date().toISOString(),
    };
    set((state) => ({
      chatMessages: [...state.chatMessages, optimistic],
      chatResponseProgress: undefined,
      chatError: undefined,
      isChatSubmitting: true,
    }));
    const progressBatcher = createChatProgressBatcher(
      (chatResponseProgress) => {
        if (request === generation) set({ chatResponseProgress });
      },
    );
    progressBatchers.add(progressBatcher);
    async function sendOptimistic() {
      const chat = await send(optimistic.id, progressBatcher.push);
      if (!chat) return undefined;
      return readUntilLoadedMessages(chat);
    }
    try {
      const deadline = Date.now() + answerDeadlineMs;
      let chat = await sendOptimistic();
      let sent = findSentMessage(chat, optimistic.id);
      while (!chat || !sent?.isAnswered) {
        if (request !== generation) return;
        const isLastRead = Date.now() >= deadline;
        if (!isLastRead) await wait(answerPollMs);
        if (request !== generation) return;
        chat = await readReachableChat();
        if (request !== generation) return;
        if (chat && !isLastRead && !findSentMessage(chat, optimistic.id)) {
          chat = await sendOptimistic();
        }
        sent = findSentMessage(chat, optimistic.id);
        if (isLastRead && !sent?.isAnswered) {
          if (chat && sent) applyChatSnapshot(chat);
          set({
            chatError: ChatErrorCode.Unanswered,
            chatResponseProgress: undefined,
          });
          return;
        }
      }
      if (request !== generation) return;
      applyChatSnapshot(chat);
    } catch (error) {
      if (request !== generation) return;
      const chat = await readReachableChat();
      if (request !== generation) return;
      const sent = findSentMessage(chat, optimistic.id);
      if (chat && sent) {
        applyChatSnapshot(chat);
        if (!sent.isAnswered) {
          set({ chatError: clientError(error, ChatErrorCode.Unanswered) });
        }
        return;
      }
      set((state) => {
        const failed: Partial<ChatService> = {
          chatMessages: state.chatMessages.filter(
            (message) => message.id !== optimistic.id,
          ),
          chatError: clientError(error, ChatErrorCode.Sending),
          chatResponseProgress: undefined,
        };
        if (draft !== undefined && state.chatInput === "") {
          failed.chatInput = draft;
        }
        return failed;
      });
    } finally {
      progressBatcher.cancel();
      progressBatchers.delete(progressBatcher);
      if (request === generation) set({ isChatSubmitting: false });
    }
  }
  async function sendTextMessage(
    type: ChatMessageDTO["type"],
    text: string,
    draft?: string,
  ) {
    await submitMessage(
      { type, text },
      (clientMessageId, onProgress) =>
        container
          .get("IChatRepository")
          .sendMessage({ text, clientMessageId }, onProgress),
      draft,
    );
  }
  return {
    ...idleChatState,
    isChatBootstrapping: true,
    ...compute(get, (state) => ({
      canSendChatInput:
        state.chatInput.trim().length > 0 && !state.isChatSubmitting,
      hasOlderChatMessages: state.olderChatCursor !== undefined,
    })),
    setChatInput(input) {
      set({ chatInput: input });
    },
    clearChatError() {
      set({ chatError: undefined });
    },
    async bootstrapChat() {
      const { isChatSubmitting } = get();
      if (isChatSubmitting) return "ok";
      const request = ++generation;
      set({ isChatBootstrapping: true, chatError: undefined });
      try {
        const { bootstrapSession } = get();
        const result = await bootstrapSession();
        if (result === "not_registered") return result;
        if (request !== generation) return "error";
        if (result !== "ok") return result;
        const chat = await container.get("IChatRepository").getChat();
        if (request !== generation) return "error";
        applyChatSnapshot(chat);
        return "ok";
      } catch (error) {
        if (request === generation)
          set({ chatError: clientError(error, ChatErrorCode.Loading) });
        return "error";
      } finally {
        if (request === generation) set({ isChatBootstrapping: false });
      }
    },
    async refreshChat() {
      const { currentUser, isChatSubmitting } = get();
      if (!currentUser || isChatSubmitting || isRefreshing) return;
      const request = generation;
      function isCurrentRefresh() {
        const current = get();
        return (
          request === generation &&
          current.currentUser === currentUser &&
          !current.isChatSubmitting
        );
      }
      isRefreshing = true;
      try {
        const newest = await container.get("IChatRepository").getChat();
        const chat = await readUntilLoadedMessages(newest);
        if (isCurrentRefresh()) applyChatSnapshot(chat);
      } catch (error) {
        if (isCurrentRefresh())
          set({ chatError: clientError(error, ChatErrorCode.Loading) });
      } finally {
        if (request === generation) isRefreshing = false;
      }
    },
    async loadOlderChatMessages() {
      const { chatId, olderChatCursor, isLoadingOlderChatMessages, chatError } =
        get();
      if (olderChatCursor === undefined || isLoadingOlderChatMessages) return;
      const request = ++olderPageRequest;
      function isCurrentPage() {
        return (
          request === olderPageRequest &&
          get().olderChatCursor === olderChatCursor
        );
      }
      set({
        isLoadingOlderChatMessages: true,
        hasLoadedOlderChatMessages: false,
        chatError:
          chatError === ChatErrorCode.LoadingOlder ? undefined : chatError,
      });
      try {
        const older = await container
          .get("IChatRepository")
          .getChat(olderChatCursor);
        if (!isCurrentPage()) return;
        if (older.chatId !== chatId) {
          set({ chatError: ChatErrorCode.LoadingOlder });
          return;
        }
        set((state) => ({
          chatMessages: mergeMessages(state.chatMessages, older.messages),
          olderChatCursor: older.olderCursor,
          hasLoadedOlderChatMessages: true,
        }));
      } catch {
        if (isCurrentPage()) set({ chatError: ChatErrorCode.LoadingOlder });
      } finally {
        if (request === olderPageRequest)
          set({ isLoadingOlderChatMessages: false });
      }
    },
    async sendChatInput() {
      const { chatInput, isChatSubmitting } = get();
      const text = chatInput.trim();
      if (!text || isChatSubmitting) return;
      set({ chatInput: "" });
      await sendTextMessage("text", text, text);
    },
    async setModel(model) {
      const { currentModel, isChatSubmitting } = get();
      if (
        (currentModel?.provider === model.provider &&
          currentModel.model === model.model) ||
        isChatSubmitting
      ) {
        return;
      }
      await sendTextMessage("command", `/model ${model.model}`);
    },
    async setReasoningEffort(effort) {
      const { reasoningEffort, isChatSubmitting } = get();
      if (effort === reasoningEffort || isChatSubmitting) return;
      await sendTextMessage("command", `/effort ${effort}`);
    },
    async sendButtonReply(buttonReply) {
      await submitMessage(
        { type: "interactive", buttonReply },
        (clientMessageId, onProgress) =>
          container
            .get("IChatRepository")
            .sendMessage({ buttonReply, clientMessageId }, onProgress),
      );
    },
    async sendChatAudio(blob, url) {
      await submitMessage(
        { type: "audio", mediaUrl: url, mimeType: blob.type },
        (clientMessageId, onProgress) =>
          container
            .get("IChatRepository")
            .sendAudio(
              { blob, mimeType: blob.type, clientMessageId },
              onProgress,
            ),
      );
    },
    invalidateChatRequests() {
      generation += 1;
      isRefreshing = false;
      for (const batcher of progressBatchers) batcher.cancel();
      progressBatchers.clear();
      set({ isChatBootstrapping: false });
    },
    resetChat() {
      const { invalidateChatRequests } = get();
      invalidateChatRequests();
      olderPageRequest += 1;
      set(idleChatState);
    },
  };
};

function findSentMessage(
  chat: WebChatDTO | undefined,
  clientMessageId: string,
) {
  return chat?.messages.find(
    (message) => message.clientMessageId === clientMessageId,
  );
}

function newestSequence(messages: ChatMessageDTO[]) {
  return messages.filter((message) => message.sequence !== undefined).at(-1)
    ?.sequence;
}

function mergeSnapshot(loaded: ChatPages, chat: ChatSnapshot): ChatPages {
  const { newestPageSequence: newestLoaded } = loaded;
  const newestPageSequence =
    chat.newestPageSequence ?? newestSequence(chat.messages);
  if (
    loaded.chatId !== chat.chatId ||
    newestLoaded === undefined ||
    chat.olderCursor === undefined ||
    chat.olderCursor > newestLoaded
  ) {
    return {
      chatId: chat.chatId,
      chatMessages: chat.messages,
      olderChatCursor: chat.olderCursor,
      newestPageSequence,
    };
  }
  let olderChatCursor: number | undefined;
  if (loaded.olderChatCursor !== undefined) {
    olderChatCursor = Math.min(loaded.olderChatCursor, chat.olderCursor);
  }
  const savedMessages = loaded.chatMessages.filter(
    (message) => message.sequence !== undefined,
  );
  return {
    chatId: chat.chatId,
    chatMessages: mergeMessages(savedMessages, chat.messages),
    olderChatCursor,
    newestPageSequence,
  };
}

function mergeMessages(loaded: ChatMessageDTO[], incoming: ChatMessageDTO[]) {
  const incomingIds = new Set(incoming.map((message) => message.id));
  const kept = loaded.filter((message) => !incomingIds.has(message.id));
  return [...incoming, ...kept].sort(
    (first, second) => messageOrder(first) - messageOrder(second),
  );
}

function messageOrder(message: ChatMessageDTO) {
  return message.sequence ?? Number.MAX_SAFE_INTEGER;
}

function wait(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
