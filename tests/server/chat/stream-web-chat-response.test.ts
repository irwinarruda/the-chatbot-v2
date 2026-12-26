import { afterEach, describe, expect, test, vi } from "vitest";
import type { ChatPageDTO } from "~/domain/chat/chat-page";
import { MessageLocale } from "~/domain/chat/message-locale";
import { ReasoningEffort } from "~/domain/chat/reasoning-effort";
import { streamWebChatResponse } from "~/server/modules/chat/controllers/stream-web-chat-response.controller";
import { LogSeverity } from "~/server/shared/gateways/logger";
import { TestLoggerGateway } from "~/server/shared/gateways/test.logger";
import { createDeferred } from "~/tests/support/create-deferred";

const currentModel = { provider: "openai-codex", model: "gpt-5.6-sol" };

function createMessaging(turn: Promise<ChatPageDTO | undefined>) {
  return {
    async receiveWebMessage() {
      return turn;
    },
    async getModelConfiguration() {
      return {
        currentModel,
        availableModels: [currentModel],
        supportedReasoningEfforts: [ReasoningEffort.Off],
      };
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
      "user@example.com",
      { text: "Hello", clientMessageId: crypto.randomUUID() },
      MessageLocale.PtBr,
      new TestLoggerGateway(),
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
      "user@example.com",
      { text: "Hello", clientMessageId: crypto.randomUUID() },
      MessageLocale.PtBr,
      new TestLoggerGateway(),
    );

    await response.text();

    expect(vi.getTimerCount()).toBe(0);
  });

  test("stops the heartbeat when the client goes away", async () => {
    vi.useFakeTimers();
    const turn = createDeferred<ChatPageDTO | undefined>();
    const response = streamWebChatResponse(
      createMessaging(turn.promise),
      "user@example.com",
      { text: "Hello", clientMessageId: crypto.randomUUID() },
      MessageLocale.PtBr,
      new TestLoggerGateway(),
    );

    await response.body?.cancel();

    expect(vi.getTimerCount()).toBe(0);
  });

  test("logs a turn that fails and tells the client it could not be completed", async () => {
    const logger = new TestLoggerGateway();
    const response = streamWebChatResponse(
      createMessaging(Promise.reject(new Error("Database is down"))),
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
