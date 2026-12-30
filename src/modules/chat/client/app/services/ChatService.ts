import { compute } from "~/client/libs/zustand/computed";
import { container } from "~/client/shared/container";
import { type ApiError, clientError } from "~/client/shared/error/ApiError";
import type {
  AppServices,
  ServiceCreator,
  SetOwn,
} from "~/client/shared/stores/app";
import { ChatErrorCode } from "~/modules/chat/client/app/entities/ChatErrorCode";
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

  setChatInput(input: string): void;
  showChatError(error: ChatErrorCode): void;
  clearChatError(): void;
  bootstrapChat(): Promise<"ok" | "error" | "unauthorized" | "not_registered">;
  refreshChat(): Promise<void>;
  loadOlderChatMessages(): Promise<void>;
  sendChatInput(): Promise<void>;
  setModel(model: AiModelSelectionResponseDTO): Promise<void>;
  setReasoningEffort(effort: ReasoningEffort): Promise<void>;
  sendChatAudio(blob: Blob, url: string): Promise<void>;
  sendButtonReply(buttonReply: string): Promise<void>;
  resetChat(): void;
  invalidateChatRequests(): void;
};

type ChatPages = Pick<
  ChatService,
  "chatId" | "chatMessages" | "olderChatCursor" | "newestPageSequence"
>;

type ChatRequests = {
  generation: number;
  olderPage: number;
  isRefreshing: boolean;
  progressBatchers: Set<ChatProgressBatcher>;
};

export const createChatService: ServiceCreator<ChatService> = (set, get) => {
  const requests: ChatRequests = {
    generation: 0,
    olderPage: 0,
    isRefreshing: false,
    progressBatchers: new Set(),
  };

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
    showChatError(chatError) {
      set({ chatError });
    },
    clearChatError() {
      set({ chatError: undefined });
    },
    async bootstrapChat() {
      const { isChatSubmitting } = get();
      if (isChatSubmitting) return "ok";
      const request = ++requests.generation;
      try {
        set({ isChatBootstrapping: true, chatError: undefined });
        const { bootstrapSession } = get();
        const result = await bootstrapSession();
        if (result === "not_registered") return result;
        if (request !== requests.generation) return "error";
        if (result !== "ok") return result;
        const chat = await container.get("IChatRepository").getChat();
        if (request !== requests.generation) return "error";
        _applyChatSnapshot(set, chat);
        return "ok";
      } catch (error) {
        if (request === requests.generation)
          set({ chatError: clientError(error, ChatErrorCode.Loading) });
        return "error";
      } finally {
        if (request === requests.generation)
          set({ isChatBootstrapping: false });
      }
    },
    async refreshChat() {
      const { currentUser, isChatSubmitting } = get();
      if (!currentUser || isChatSubmitting || requests.isRefreshing) return;
      const request = requests.generation;
      requests.isRefreshing = true;
      try {
        const newest = await container.get("IChatRepository").getChat();
        const chat = await _readUntilLoadedMessages(get, newest);
        if (_isCurrentRefresh(get, requests, request, currentUser))
          _applyChatSnapshot(set, chat);
      } catch (error) {
        if (_isCurrentRefresh(get, requests, request, currentUser))
          set({ chatError: clientError(error, ChatErrorCode.Loading) });
      } finally {
        if (request === requests.generation) requests.isRefreshing = false;
      }
    },
    async loadOlderChatMessages() {
      const { chatId, olderChatCursor, isLoadingOlderChatMessages, chatError } =
        get();
      if (olderChatCursor === undefined || isLoadingOlderChatMessages) return;
      const request = ++requests.olderPage;
      try {
        set({
          isLoadingOlderChatMessages: true,
          hasLoadedOlderChatMessages: false,
          chatError:
            chatError === ChatErrorCode.LoadingOlder ? undefined : chatError,
        });
        const older = await container
          .get("IChatRepository")
          .getChat(olderChatCursor);
        if (!_isCurrentPage(get, requests, request, olderChatCursor)) return;
        if (older.chatId !== chatId) {
          set({ chatError: ChatErrorCode.LoadingOlder });
          return;
        }
        set((state) => ({
          chatMessages: _mergeMessages(state.chatMessages, older.messages),
          olderChatCursor: older.olderCursor,
          hasLoadedOlderChatMessages: true,
        }));
      } catch {
        if (_isCurrentPage(get, requests, request, olderChatCursor))
          set({ chatError: ChatErrorCode.LoadingOlder });
      } finally {
        if (request === requests.olderPage)
          set({ isLoadingOlderChatMessages: false });
      }
    },
    async sendChatInput() {
      const { chatInput, isChatSubmitting } = get();
      const text = chatInput.trim();
      if (!text || isChatSubmitting) return;
      set({ chatInput: "" });
      await _sendTextMessage(set, get, requests, "text", text, text);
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
      await _sendTextMessage(
        set,
        get,
        requests,
        "command",
        `/model ${model.model}`,
      );
    },
    async setReasoningEffort(effort) {
      const { reasoningEffort, isChatSubmitting } = get();
      if (effort === reasoningEffort || isChatSubmitting) return;
      await _sendTextMessage(
        set,
        get,
        requests,
        "command",
        `/effort ${effort}`,
      );
    },
    async sendButtonReply(buttonReply) {
      await _submitMessage(
        set,
        get,
        requests,
        { type: "interactive", buttonReply },
        (clientMessageId, onProgress) =>
          container
            .get("IChatRepository")
            .sendMessage({ buttonReply, clientMessageId }, onProgress),
      );
    },
    async sendChatAudio(blob, url) {
      await _submitMessage(
        set,
        get,
        requests,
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
      requests.generation += 1;
      requests.isRefreshing = false;
      for (const batcher of requests.progressBatchers) batcher.cancel();
      requests.progressBatchers.clear();
      set({ isChatBootstrapping: false });
    },
    resetChat() {
      const { invalidateChatRequests } = get();
      invalidateChatRequests();
      requests.olderPage += 1;
      set(idleChatState);
    },
  };
};

async function _sendTextMessage(
  set: SetOwn<ChatService>,
  get: () => AppServices,
  requests: ChatRequests,
  type: ChatMessageDTO["type"],
  text: string,
  draft?: string,
) {
  await _submitMessage(
    set,
    get,
    requests,
    { type, text },
    (clientMessageId, onProgress) =>
      container
        .get("IChatRepository")
        .sendMessage({ text, clientMessageId }, onProgress),
    draft,
  );
}

async function _submitMessage(
  set: SetOwn<ChatService>,
  get: () => AppServices,
  requests: ChatRequests,
  content: ChatMessageContent,
  send: ChatSend,
  draft?: string,
) {
  const { isChatSubmitting, invalidateChatRequests } = get();
  if (isChatSubmitting) return;
  invalidateChatRequests();
  const request = requests.generation;
  const optimistic: ChatMessageDTO = {
    ...content,
    id: crypto.randomUUID(),
    userType: "user",
    createdAt: new Date().toISOString(),
  };
  const progressBatcher = createChatProgressBatcher((chatResponseProgress) => {
    if (request === requests.generation) set({ chatResponseProgress });
  });
  requests.progressBatchers.add(progressBatcher);
  try {
    set((state) => ({
      chatMessages: [...state.chatMessages, optimistic],
      chatResponseProgress: undefined,
      chatError: undefined,
      isChatSubmitting: true,
    }));
    const deadline = Date.now() + answerDeadlineMs;
    let chat = await _sendMessage(
      get,
      send,
      optimistic.id,
      progressBatcher.push,
    );
    let sent = _findSentMessage(chat, optimistic.id);
    while (!chat || !sent?.isAnswered) {
      if (request !== requests.generation) return;
      const isLastRead = Date.now() >= deadline;
      if (!isLastRead) await _wait(answerPollMs);
      if (request !== requests.generation) return;
      chat = await _readReachableChat(get);
      if (request !== requests.generation) return;
      if (chat && !isLastRead && !_findSentMessage(chat, optimistic.id)) {
        chat = await _sendMessage(
          get,
          send,
          optimistic.id,
          progressBatcher.push,
        );
      }
      sent = _findSentMessage(chat, optimistic.id);
      if (isLastRead && !sent?.isAnswered) {
        if (chat && sent) _applyChatSnapshot(set, chat);
        set({
          chatError: ChatErrorCode.Unanswered,
          chatResponseProgress: undefined,
        });
        return;
      }
    }
    if (request !== requests.generation) return;
    _applyChatSnapshot(set, chat);
  } catch (error) {
    if (request !== requests.generation) return;
    const chat = await _readReachableChat(get);
    if (request !== requests.generation) return;
    const sent = _findSentMessage(chat, optimistic.id);
    if (chat && sent) {
      _applyChatSnapshot(set, chat);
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
    requests.progressBatchers.delete(progressBatcher);
    if (request === requests.generation) set({ isChatSubmitting: false });
  }
}

function _isCurrentRefresh(
  get: () => AppServices,
  requests: ChatRequests,
  request: number,
  user: AppServices["currentUser"],
) {
  const { currentUser, isChatSubmitting } = get();
  return (
    request === requests.generation && currentUser === user && !isChatSubmitting
  );
}

function _isCurrentPage(
  get: () => AppServices,
  requests: ChatRequests,
  request: number,
  cursor: number,
) {
  const { olderChatCursor } = get();
  return request === requests.olderPage && olderChatCursor === cursor;
}

async function _sendMessage(
  get: () => AppServices,
  send: ChatSend,
  clientMessageId: string,
  onProgress: ChatProgressListener,
) {
  const chat = await send(clientMessageId, onProgress);
  if (!chat) return undefined;
  return _readUntilLoadedMessages(get, chat);
}

async function _readReachableChat(get: () => AppServices) {
  try {
    const chat = await container.get("IChatRepository").getChat();
    return await _readUntilLoadedMessages(get, chat);
  } catch {
    return undefined;
  }
}

async function _readUntilLoadedMessages(
  get: () => AppServices,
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
      messages = _mergeMessages(messages, older.messages);
      olderCursor = older.olderCursor;
    }
    return {
      ...chat,
      messages,
      olderCursor,
      newestPageSequence: _newestSequence(chat.messages),
    };
  } catch {
    return chat;
  }
}

function _applyChatSnapshot(set: SetOwn<ChatService>, chat: ChatSnapshot) {
  set((state) => ({
    ..._mergeSnapshot(state, chat),
    chatResponseProgress: undefined,
    currentModel: chat.currentModel,
    availableModels: chat.availableModels,
    reasoningEffort: chat.reasoningEffort,
    supportedReasoningEfforts: chat.supportedReasoningEfforts,
  }));
}

function _findSentMessage(
  chat: WebChatDTO | undefined,
  clientMessageId: string,
) {
  return chat?.messages.find(
    (message) => message.clientMessageId === clientMessageId,
  );
}

function _newestSequence(messages: ChatMessageDTO[]) {
  return messages.filter((message) => message.sequence !== undefined).at(-1)
    ?.sequence;
}

function _mergeSnapshot(loaded: ChatPages, chat: ChatSnapshot): ChatPages {
  const { newestPageSequence: newestLoaded } = loaded;
  const newestPageSequence =
    chat.newestPageSequence ?? _newestSequence(chat.messages);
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
    chatMessages: _mergeMessages(savedMessages, chat.messages),
    olderChatCursor,
    newestPageSequence,
  };
}

function _mergeMessages(loaded: ChatMessageDTO[], incoming: ChatMessageDTO[]) {
  const incomingIds = new Set(incoming.map((message) => message.id));
  const kept = loaded.filter((message) => !incomingIds.has(message.id));
  return [...incoming, ...kept].sort(
    (first, second) => _messageOrder(first) - _messageOrder(second),
  );
}

function _messageOrder(message: ChatMessageDTO) {
  return message.sequence ?? Number.MAX_SAFE_INTEGER;
}

function _wait(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
