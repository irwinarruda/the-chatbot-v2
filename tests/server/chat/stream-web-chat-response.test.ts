import { afterEach, describe, expect, test, vi } from "vitest";
import type { ChatPageDTO } from "~/modules/chat/domain/chat-page";
import { MessageLocale } from "~/modules/chat/domain/message-locale";
import { ReasoningEffort } from "~/modules/chat/domain/reasoning-effort";
import { streamWebChatResponse } from "~/modules/chat/server/controllers/stream-web-chat-response.controller";
import { LogSeverity } from "~/server/shared/gateways/logger";
import { MemoryLoggerGateway } from "~/server/shared/gateways/memory.logger";
import { createDeferred } from "~/tests/support/create-deferred";

const currentModel = { provider: "openai-codex", model: "gpt-5.6-sol" };

const aiModels = {
  async getModelConfiguration() {
    return {
      currentModel,
      availableModels: [currentModel],
      supportedReasoningEfforts: [ReasoningEffort.Off],
    };
  },
};

function createMessaging(turn: Promise<ChatPageDTO | undefined>) {
  return {
    async receiveWebMessage() {
      return turn;
    },
  };
}

describe("streamWebChatResponse", () => {
  afterEach(() => vi.useRealTimers());

  test("sends a heartbeat line while the turn is silent and ends with the snapshot", async () => {
    vi.useFakeTimers();
    const turn = createDeferred<ChatPageDTO | undefined>();
    const response = streamWebChatResponse(
      createMessaging(turn.promise),
      aiModels,
      "user@example.com",
      { text: "Hello", clientMessageId: crypto.randomUUID() },
      MessageLocale.PtBr,
      new MemoryLoggerGateway(),
    );
    const reading = response.text();

    await vi.advanceTimersByTimeAsync(30_000);
    turn.resolve(undefined);
    const lines = (await reading).split("\n");

    expect(lines.slice(0, 2)).toEqual(["", ""]);
    expect(JSON.parse(lines[2] ?? "")).toMatchObject({
      type: "snapshot",
      chat: { messages: [], currentModel },
    });
  });

  test("stops the heartbeat once the response is finished", async () => {
    vi.useFakeTimers();
    const response = streamWebChatResponse(
      createMessaging(Promise.resolve(undefined)),
      aiModels,
      "user@example.com",
      { text: "Hello", clientMessageId: crypto.randomUUID() },
      MessageLocale.PtBr,
      new MemoryLoggerGateway(),
    );

    await response.text();

    expect(vi.getTimerCount()).toBe(0);
  });

  test("stops the heartbeat when the client goes away", async () => {
    vi.useFakeTimers();
    const turn = createDeferred<ChatPageDTO | undefined>();
    const response = streamWebChatResponse(
      createMessaging(turn.promise),
      aiModels,
      "user@example.com",
      { text: "Hello", clientMessageId: crypto.randomUUID() },
      MessageLocale.PtBr,
      new MemoryLoggerGateway(),
    );

    await response.body?.cancel();

    expect(vi.getTimerCount()).toBe(0);
  });

  test("logs a turn that fails and tells the client it could not be completed", async () => {
    const logger = new MemoryLoggerGateway();
    const response = streamWebChatResponse(
      createMessaging(Promise.reject(new Error("Database is down"))),
      aiModels,
      "user@example.com",
      { text: "Hello", clientMessageId: crypto.randomUUID() },
      MessageLocale.PtBr,
      logger,
    );

    const lines = (await response.text()).split("\n").filter(Boolean);

    expect(JSON.parse(lines[0] ?? "")).toMatchObject({ type: "error" });
    expect(logger.events).toEqual([
      expect.objectContaining({
        name: "chat.stream.failed",
        severity: LogSeverity.Error,
        attributes: expect.objectContaining({
          "exception.message": "Database is down",
        }),
      }),
    ]);
  });
});
