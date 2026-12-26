import { afterEach, describe, expect, test, vi } from "vitest";
import { create } from "zustand";
import { computed } from "zustand-computed-state";
import type { ChatRepository } from "~/client/modules/chat/app/repositories/ChatRepository";
import {
  type ChatService,
  createChatService,
} from "~/client/modules/chat/app/services/ChatService";
import type { SessionService } from "~/client/modules/identity/app/services/SessionService";
import { container } from "~/client/shared/container";
import type { ChatMessageDTO, WebChatDTO } from "~/contracts/http/chat/chat";
import { ReasoningEffort } from "~/domain/chat/reasoning-effort";
import { createDeferred } from "~/tests/support/create-deferred";

type TestChatState = ChatService &
  Pick<SessionService, "currentUser" | "bootstrapSession">;

const pageTurns = 2;
const currentModel = { provider: "openai-codex", model: "gpt-5.6-sol" };

class PagedChatRepository implements ChatRepository {
  turns: ChatMessageDTO[][] = [];
  reads: (number | undefined)[] = [];
  chatId = crypto.randomUUID();
  private sequence = 0;

  ask(question: string, clientMessageId?: string) {
    const turn = [this.createMessage("user", question, clientMessageId)];
    this.turns.push(turn);
    return turn;
  }

  addTurn(question: string, clientMessageId?: string) {
    this.answer(this.ask(question, clientMessageId), `Re: ${question}`);
  }

  answer(turn: ChatMessageDTO[], text: string) {
    turn[0] = { ...turn[0], isAnswered: true };
    turn.push(this.createMessage("bot", text));
  }

  async getChat(before?: number): Promise<WebChatDTO> {
    this.reads.push(before);
    return this.readPage(before);
  }

  async sendMessage(dto: { text?: string; clientMessageId: string }) {
    this.addTurn(dto.text ?? "", dto.clientMessageId);
    return this.readPage();
  }

  async sendAudio() {
    return undefined;
  }

  readPage(before = Number.MAX_SAFE_INTEGER): WebChatDTO {
    const older = this.turns.filter(
      ([first]) => (first.sequence ?? 0) < before,
    );
    const page = older.slice(-pageTurns);
    return {
      chatId: this.chatId,
      messages: page
        .flat()
        .sort(
          (first, second) => (first.sequence ?? 0) - (second.sequence ?? 0),
        ),
      olderCursor:
        older.length > pageTurns ? page[0]?.[0]?.sequence : undefined,
      currentModel,
      availableModels: [currentModel],
      reasoningEffort: ReasoningEffort.Off,
      supportedReasoningEfforts: [ReasoningEffort.Off],
    };
  }

  private createMessage(
    userType: "user" | "bot",
    text: string,
    clientMessageId?: string,
  ): ChatMessageDTO {
    this.sequence += 1;
    return {
      id: crypto.randomUUID(),
      sequence: this.sequence,
      clientMessageId,
      type: "text",
      userType,
      text,
      isAnswered: userType === "user" ? false : undefined,
      createdAt: "2026-07-14T12:00:00.000Z",
    };
  }
}

async function openChat(turnCount: number) {
  const repository = new PagedChatRepository();
  for (let turn = 1; turn <= turnCount; turn += 1) {
    repository.addTurn(`Question ${turn}`);
  }
  container.register("ChatRepository", repository);
  const store = create<TestChatState>()(
    computed((...args) => ({
      ...createChatService(...args),
      currentUser: { id: "user", name: "Irwin", phoneNumber: "5511999999999" },
      bootstrapSession: async () => "ok" as const,
    })),
  );
  await store.getState().bootstrapChat();
  repository.reads = [];
  function texts() {
    return store.getState().chatMessages.map((message) => message.text);
  }
  function savedTexts() {
    return repository.turns
      .flat()
      .sort((first, second) => (first.sequence ?? 0) - (second.sequence ?? 0))
      .map((message) => message.text);
  }
  return { repository, store, texts, savedTexts };
}

describe("chat pages", () => {
  afterEach(() => vi.useRealTimers());

  test("opens on the newest page and loads older ones until the first message", async () => {
    const { repository, store, texts, savedTexts } = await openChat(5);
    expect(texts()).toEqual(savedTexts().slice(-4));
    expect(store.getState().hasOlderChatMessages).toBe(true);

    await store.getState().loadOlderChatMessages();
    expect(texts()).toEqual(savedTexts().slice(-8));
    await store.getState().loadOlderChatMessages();
    await store.getState().loadOlderChatMessages();

    expect(texts()).toEqual(savedTexts());
    expect(store.getState().hasOlderChatMessages).toBe(false);
    expect(repository.reads).toEqual([7, 3]);
  });

  test("asks for one older page at a time", async () => {
    const { repository, store } = await openChat(5);

    await Promise.all([
      store.getState().loadOlderChatMessages(),
      store.getState().loadOlderChatMessages(),
    ]);

    expect(repository.reads).toHaveLength(1);
  });

  test("a refresh keeps the older pages and adds what is new", async () => {
    const { repository, store, texts, savedTexts } = await openChat(6);
    await store.getState().loadOlderChatMessages();
    repository.addTurn("From WhatsApp");

    await store.getState().refreshChat();

    expect(texts()).toEqual(savedTexts().slice(4));
    await store.getState().loadOlderChatMessages();
    expect(texts()).toEqual(savedTexts());
  });

  test("a refresh reads every page between the newest one and what is on screen", async () => {
    const { repository, store, texts, savedTexts } = await openChat(4);
    for (let turn = 1; turn <= 5; turn += 1) {
      repository.addTurn(`From WhatsApp ${turn}`);
    }

    await store.getState().refreshChat();

    expect(texts()).toEqual(savedTexts().slice(4));
    expect(store.getState().hasOlderChatMessages).toBe(true);
  });

  test("shows only the newest page when the pages between cannot be read", async () => {
    const { repository, store, texts, savedTexts } = await openChat(4);
    for (let turn = 1; turn <= 5; turn += 1) {
      repository.addTurn(`From WhatsApp ${turn}`);
    }
    const read = vi
      .spyOn(repository, "getChat")
      .mockResolvedValueOnce(repository.readPage())
      .mockRejectedValueOnce(new TypeError("Failed to fetch"));

    await store.getState().refreshChat();
    read.mockRestore();

    expect(texts()).toEqual(savedTexts().slice(-4));
    while (store.getState().hasOlderChatMessages) {
      await store.getState().loadOlderChatMessages();
    }
    expect(texts()).toEqual(savedTexts());
  });

  test("a refresh replaces a message that was still waiting for its answer", async () => {
    const { repository, store, texts, savedTexts } = await openChat(3);
    const waiting = repository.ask("From WhatsApp");
    await store.getState().refreshChat();
    expect(store.getState().chatMessages.at(-1)?.isAnswered).toBe(false);
    repository.addTurn("Asked meanwhile");
    repository.answer(waiting, "Late answer");

    await store.getState().refreshChat();

    expect(texts()).toEqual(savedTexts().slice(2));
    expect(texts().at(-1)).toBe("Late answer");
    const answered = store
      .getState()
      .chatMessages.find((message) => message.text === "From WhatsApp");
    expect(answered?.isAnswered).toBe(true);
  });

  test("a refresh leaves no hole after an older page with a late answer", async () => {
    const { repository, store, texts, savedTexts } = await openChat(2);
    const slow = repository.ask("Slow question");
    repository.addTurn("Quick question 1");
    repository.addTurn("Quick question 2");
    await store.getState().bootstrapChat();
    repository.addTurn("Before the late answer 1");
    repository.addTurn("Before the late answer 2");
    repository.answer(slow, "Late answer");
    await store.getState().loadOlderChatMessages();
    repository.addTurn("After the late answer");

    await store.getState().refreshChat();

    expect(texts()).toEqual(savedTexts().slice(2));
    expect(texts()).toContain("Before the late answer 1");
  });

  test("never mixes in messages of another chat", async () => {
    const { repository, store, texts, savedTexts } = await openChat(0);
    for (let turn = 1; turn <= 3; turn += 1) {
      repository.addTurn(`Mine ${turn}`);
      repository.addTurn(`Another account ${turn}`);
    }
    const allTurns = repository.turns;
    repository.turns = allTurns.filter((_, index) => index % 2 === 0);
    await store.getState().bootstrapChat();
    const mine = texts();
    repository.turns = allTurns.filter((_, index) => index % 2 === 1);
    repository.chatId = crypto.randomUUID();

    await store.getState().loadOlderChatMessages();
    expect(texts()).toEqual(mine);
    expect(store.getState().chatError).toBe("loadingOlder");
    await store.getState().refreshChat();

    expect(texts()).toEqual(savedTexts().slice(-4));
  });

  test("orders an older page by when each message was saved", async () => {
    const { repository, store, texts, savedTexts } = await openChat(0);
    const slow = repository.ask("Slow question");
    repository.addTurn("Quick question");
    repository.answer(slow, "Slow answer");
    repository.addTurn("Last question");
    await store.getState().bootstrapChat();

    await store.getState().loadOlderChatMessages();

    expect(texts()).toEqual(savedTexts());
  });

  test("a send keeps the older pages and replaces the optimistic message", async () => {
    const { store, texts, savedTexts } = await openChat(6);
    await store.getState().loadOlderChatMessages();
    store.getState().setChatInput("Hello");

    await store.getState().sendChatInput();

    expect(texts()).toEqual(savedTexts().slice(4));
    expect(store.getState().chatError).toBeUndefined();
  });

  test("finds the sent message behind a page of newer ones after a lost connection", async () => {
    vi.useFakeTimers();
    const { repository, store, texts, savedTexts } = await openChat(4);
    const send = vi
      .spyOn(repository, "sendMessage")
      .mockImplementation(async (dto) => {
        repository.addTurn(dto.text ?? "", dto.clientMessageId);
        for (let turn = 1; turn <= 3; turn += 1) {
          repository.addTurn(`From WhatsApp ${turn}`);
        }
        return undefined as never;
      });
    store.getState().setChatInput("Hello");

    const sending = store.getState().sendChatInput();
    await vi.advanceTimersByTimeAsync(3_000);
    await sending;

    expect(send).toHaveBeenCalledTimes(1);
    expect(store.getState().chatError).toBeUndefined();
    expect(texts()).toEqual(savedTexts().slice(4));
  });

  test("an older page that fails can be asked for again", async () => {
    const { repository, store, texts, savedTexts } = await openChat(3);
    vi.spyOn(repository, "getChat").mockRejectedValueOnce(
      new TypeError("Failed to fetch"),
    );

    await store.getState().loadOlderChatMessages();
    expect(store.getState().chatError).toBe("loadingOlder");
    expect(store.getState().hasLoadedOlderChatMessages).toBe(false);
    expect(store.getState().isLoadingOlderChatMessages).toBe(false);
    await store.getState().loadOlderChatMessages();

    expect(store.getState().chatError).toBeUndefined();
    expect(store.getState().hasLoadedOlderChatMessages).toBe(true);
    expect(texts()).toEqual(savedTexts());
  });

  test("an older page leaves an unrelated error on screen", async () => {
    const { store, texts, savedTexts } = await openChat(3);
    store.setState({ chatError: "microphone" });

    await store.getState().loadOlderChatMessages();

    expect(store.getState().chatError).toBe("microphone");
    expect(texts()).toEqual(savedTexts());
  });

  test("an older page that arrives after leaving the chat is ignored", async () => {
    const { repository, store, texts } = await openChat(3);
    const reading = createDeferred<WebChatDTO>();
    vi.spyOn(repository, "getChat").mockReturnValueOnce(reading.promise);

    const loading = store.getState().loadOlderChatMessages();
    store.getState().resetChat();
    reading.resolve(repository.readPage(3));
    await loading;

    expect(texts()).toEqual([]);
    expect(store.getState().hasOlderChatMessages).toBe(false);
  });

  test("an older page that fails after reopening the chat does not disturb the new one", async () => {
    const { repository, store, texts, savedTexts } = await openChat(3);
    const abandoned = createDeferred<WebChatDTO>();
    const current = createDeferred<WebChatDTO>();
    const read = vi.spyOn(repository, "getChat");
    read.mockReturnValueOnce(abandoned.promise);
    const abandonedLoad = store.getState().loadOlderChatMessages();
    store.getState().resetChat();
    await store.getState().bootstrapChat();
    read.mockReturnValueOnce(current.promise);
    const currentLoad = store.getState().loadOlderChatMessages();

    abandoned.reject(new TypeError("Failed to fetch"));
    await abandonedLoad;

    expect(store.getState().chatError).toBeUndefined();
    expect(store.getState().isLoadingOlderChatMessages).toBe(true);
    current.resolve(repository.readPage(3));
    await currentLoad;
    expect(store.getState().isLoadingOlderChatMessages).toBe(false);
    expect(texts()).toEqual(savedTexts());
  });
});
