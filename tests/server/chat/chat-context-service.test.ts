import { describe, expect, test } from "vitest";
import type { AiChatContextMessageDTO } from "~/modules/chat/domain/ai-chat";
import {
  type AiContextCompactionPolicy,
  createAiContextCompactionPolicy,
} from "~/modules/chat/domain/ai-context-compaction-policy";
import { Chat } from "~/modules/chat/domain/chat";
import { MessageContentType } from "~/modules/chat/domain/message-content-type";
import { ToolResultStatus } from "~/modules/chat/domain/tool-result-status";
import { ScriptedAiChatGateway } from "~/modules/chat/server/gateways/scripted.ai-chat";
import type { ChatRepository } from "~/modules/chat/server/repositories/chat.repository";
import { ChatContextService } from "~/modules/chat/server/services/chat-context.service";
import { MemoryLoggerGateway } from "~/server/shared/gateways/memory.logger";

const channelAddress = "user@example.com";

class ChatConversation {
  readonly chat = new Chat();
  readonly aiGateway = new ScriptedAiChatGateway();
  readonly context: ChatContextService;

  constructor() {
    this.chat.addUser("user-1");
    this.context = new ChatContextService(
      { saveSummary: async () => {} } as unknown as ChatRepository,
      this.aiGateway,
      new MemoryLoggerGateway(),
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
    this.read(turnId, ...results);
    return turnId;
  }

  read(turnId: string, ...results: unknown[]): void {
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

  test("a smaller read after a cut one is seen whole and the cut one keeps the room left", async () => {
    const conversation = new ChatConversation();
    conversation.aiGateway.contextWindowTokens = 200_000;
    const smaller = createTransactions(1_500);
    const turnId = conversation.ask(createTransactions(9_000));
    conversation.read(turnId, smaller);
    const messages = await conversation.build(turnId);
    const { hardInputTokens } = conversation.policy;

    expect(getToolData(messages)).toEqual([
      expect.objectContaining({ incomplete: expect.any(String) }),
      smaller,
    ]);
    expect(conversation.estimate(messages)).toBeLessThan(hardInputTokens);
    expect(conversation.estimate(messages)).toBeGreaterThan(
      hardInputTokens * 0.6,
    );
  });

  test("a past result that cutting would not shorten is kept whole", async () => {
    const conversation = new ChatConversation();
    const maximumCharacters = conversation.policy.pastToolResultTokens * 3;
    let count = 1;
    while (
      JSON.stringify(createTransactions(count)).length <= maximumCharacters
    ) {
      count++;
    }
    const result = createTransactions(count);
    conversation.answer(conversation.ask(result));

    expect(getToolData(await conversation.build(conversation.ask()))).toEqual([
      result,
    ]);
  });

  describe("when the whole result does not fit beside the older turns", () => {
    function createLongConversation(): ChatConversation {
      const conversation = new ChatConversation();
      conversation.aiGateway.contextWindowTokens = 400_000;
      for (let turn = 0; turn < 8; turn++) {
        conversation.answer(
          conversation.ask(
            createTransactions(1_000),
            createTransactions(1_000),
          ),
        );
      }
      return conversation;
    }

    test("the older turns are summarized so the turn that asked sees it whole", async () => {
      const conversation = createLongConversation();
      const large = createTransactions(6_200);
      const messages = await conversation.build(conversation.ask(large));

      expect(getToolData(messages).at(-1)).toEqual(large);
      expect(conversation.aiGateway.summaryCalls).toBe(1);
      expect(conversation.chat.getUncompactedTurns()).toHaveLength(7);
    });

    test("nothing is summarized when it would have to be cut anyway", async () => {
      const conversation = createLongConversation();
      const messages = await conversation.build(
        conversation.ask(createTransactions(9_000)),
      );

      expect(getToolData(messages).at(-1)).toHaveProperty("incomplete");
      expect(conversation.aiGateway.summaryCalls).toBe(0);
    });

    test("it is cut when the summary fails", async () => {
      const conversation = createLongConversation();
      conversation.aiGateway.summaryError = new Error("Summary failed");
      const messages = await conversation.build(
        conversation.ask(createTransactions(6_200)),
      );

      expect(getToolData(messages).at(-1)).toHaveProperty("incomplete");
      expect(conversation.chat.summary).toBeUndefined();
    });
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
