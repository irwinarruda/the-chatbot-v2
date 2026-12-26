import { describe, expect, test } from "vitest";
import {
  type AiContextCompactionPolicy,
  createAiContextCompactionPolicy,
} from "~/domain/chat/ai-context-compaction-policy";
import { Chat } from "~/domain/chat/chat";
import { MessageContentType } from "~/domain/chat/message-content-type";
import { ToolResultStatus } from "~/domain/chat/tool-result-status";
import type { AiChatContextMessageDTO } from "~/server/modules/chat/gateways/ai-chat";
import { TestAiChatGateway } from "~/server/modules/chat/gateways/test.ai-chat";
import type { ChatRepository } from "~/server/modules/chat/repositories/chat.repository";
import { ChatContextService } from "~/server/modules/chat/services/chat-context.service";
import { TestLoggerGateway } from "~/server/shared/gateways/test.logger";

const channelAddress = "user@example.com";

class ChatConversation {
  readonly chat = new Chat();
  readonly aiGateway = new TestAiChatGateway();
  readonly context: ChatContextService;

  constructor() {
    this.chat.addUser("user-1");
    this.context = new ChatContextService(
      { saveSummary: async () => {} } as unknown as ChatRepository,
      this.aiGateway,
      new TestLoggerGateway(),
    );
  }

  get policy(): AiContextCompactionPolicy {
    return createAiContextCompactionPolicy(
      this.aiGateway.contextWindowTokens,
      this.aiGateway.maxOutputTokens,
    );
  }

  ask(...results: unknown[]): string {
    const turnId = this.chat.addUserTextMessage("How much did I spend?").turnId;
    const generation = this.chat.addGeneration({
      turnId,
      provider: "test",
      model: "test-model",
      api: "test-api",
      reasoningEffort: this.chat.reasoningEffort,
      finishReason: "toolUse",
    });
    for (const data of results) {
      const callId = `call-${this.chat.messages.length}`;
      this.chat.addAssistantToolCall(turnId, generation.id, {
        type: MessageContentType.ToolCall,
        callId,
        name: "get_latest_transactions",
        arguments: {},
      });
      this.chat.addToolResult(turnId, {
        type: MessageContentType.ToolResult,
        callId,
        outcome: { status: ToolResultStatus.Succeeded, data },
      });
    }
    return turnId;
  }

  answer(turnId: string): void {
    this.chat.addAssistantTextMessage("You spent 10.", { turnId });
    this.chat.messages.forEach((message, index) => {
      message.sequence = index + 1;
    });
  }

  build(turnId: string): Promise<AiChatContextMessageDTO[]> {
    return this.context.build(
      this.chat,
      channelAddress,
      [],
      turnId,
      this.aiGateway.getDefaultModel(),
    );
  }

  estimate(messages: AiChatContextMessageDTO[]): number {
    return this.aiGateway.estimateInputTokens({
      idUser: "user-1",
      model: this.aiGateway.getDefaultModel(),
      channelAddress,
      messages,
      tools: [],
    });
  }
}

function createTransactions(count: number) {
  return {
    count,
    transactions: Array.from({ length: count }, (_, index) => ({
      id: `transaction-${index}`,
      description: "Mercado e padaria",
    })),
  };
}

function getToolData(messages: AiChatContextMessageDTO[]): unknown[] {
  return messages.flatMap(({ content }) =>
    content.type === MessageContentType.ToolResult &&
    content.outcome.status === ToolResultStatus.Succeeded
      ? [content.outcome.data]
      : [],
  );
}

describe("ChatContextService tool results", () => {
  test("the turn that asked sees the whole result and later turns see its start and end", async () => {
    const conversation = new ChatConversation();
    const small = createTransactions(3);
    const large = createTransactions(3_000);
    const firstTurn = conversation.ask(small, large);

    expect(getToolData(await conversation.build(firstTurn))).toEqual([
      small,
      large,
    ]);

    conversation.answer(firstTurn);
    const messages = await conversation.build(conversation.ask());
    const [pastSmall, pastLarge] = getToolData(messages);

    expect(pastSmall).toEqual(small);
    expect(pastLarge).toEqual({
      incomplete: expect.stringMatching(
        /cut.*middle is missing.*read it again.*Never repeat a call that creates or changes/,
      ),
      start: expect.stringMatching(/^\{"count":3000,.*transaction-0"/),
      end: expect.stringMatching(/transaction-2999".*\]\}$/),
    });
    expect(conversation.aiGateway.summaryCalls).toBe(0);
    expect(
      conversation.estimate(messages) - conversation.estimate([]),
    ).toBeLessThan(conversation.policy.pastToolResultTokens * 2);
    expect(getToolData(conversation.chat.messages as never)).toEqual([
      small,
      large,
    ]);
  });

  test("results too large for the model are cut to what fits in the turn that asked", async () => {
    const conversation = new ChatConversation();
    conversation.aiGateway.contextWindowTokens = 200_000;
    const messages = await conversation.build(
      conversation.ask(createTransactions(9_000), createTransactions(9_000)),
    );
    const { hardInputTokens } = conversation.policy;

    expect(getToolData(messages)).toEqual([
      expect.objectContaining({ incomplete: expect.any(String) }),
      expect.objectContaining({ incomplete: expect.any(String) }),
    ]);
    expect(conversation.estimate(messages)).toBeLessThan(hardInputTokens);
    expect(conversation.estimate(messages)).toBeGreaterThan(
      hardInputTokens * 0.6,
    );
  });

  test("a turn with a result larger than the model can still be summarized", async () => {
    const conversation = new ChatConversation();
    conversation.aiGateway.contextWindowTokens = 200_000;
    conversation.answer(conversation.ask(createTransactions(20_000)));
    for (let turn = 0; turn < 6; turn++) {
      conversation.answer(conversation.ask());
    }

    const isCompacted = await conversation.context.compactAll(
      conversation.chat,
      "user-1",
      channelAddress,
      conversation.aiGateway.getDefaultModel(),
    );

    expect(isCompacted).toBe(true);
    expect(conversation.aiGateway.summaryRequests).toHaveLength(1);
    const [summarized] = conversation.aiGateway.summaryRequests;
    expect(getToolData(summarized)).toEqual([
      expect.objectContaining({ incomplete: expect.any(String) }),
    ]);
    expect(conversation.estimate(summarized)).toBeLessThan(
      conversation.policy.hardInputTokens,
    );
  });
});
