import { v4 as uuidv4 } from "uuid";
import { vi } from "vitest";
import { createAiContextCompactionPolicy } from "~/domain/chat/ai-context-compaction-policy";
import { Chat } from "~/domain/chat/chat";
import { ChatChannel } from "~/domain/chat/chat-channel";
import { ConversationSummary } from "~/domain/chat/conversation-summary";
import { Message, type ToolResultContent } from "~/domain/chat/message";
import { MessageAudience } from "~/domain/chat/message-audience";
import { MessageContentType } from "~/domain/chat/message-content-type";
import { MessageLocale } from "~/domain/chat/message-locale";
import { MessageRole } from "~/domain/chat/message-role";
import { ReasoningEffort } from "~/domain/chat/reasoning-effort";
import { ToolResultStatus } from "~/domain/chat/tool-result-status";
import { User } from "~/domain/identity/user";
import { ValidationException } from "~/domain/shared/domain-errors";
import type {
  AiChatContextMessageDTO,
  AiChatGateway,
} from "~/server/modules/chat/gateways/ai-chat";
import { TestWhatsAppMessagingGateway } from "~/server/modules/chat/gateways/test.whatsapp-messaging";
import { ChatRepository } from "~/server/modules/chat/repositories/chat.repository";
import {
  MessageLoader,
  MessageTemplate,
} from "~/server/modules/chat/utils/message-loader";
import { UnauthorizedException } from "~/server/shared/errors/application-errors";
import { LogSeverity } from "~/server/shared/gateways/logger";
import { createAppGoogleLoginState } from "~/tests/support/create-app-google-login-state";
import { orquestrator } from "~/tests/support/orchestrator";

function createReceiveMessage(message: string): string {
  return JSON.stringify(message);
}

function estimateCurrentRequest(chat: Chat, channelAddress: string): number {
  const tools = orquestrator.aiToolService.getDefinitions();
  const gateway = orquestrator.aiGateway;
  return gateway.estimateInputTokens({
    idUser: chat.idUser ?? chat.id,
    model: gateway.getDefaultModel(),
    channelAddress,
    messages: chat.getModelMessages().map((message) => {
      const contextMessage: AiChatContextMessageDTO = {
        role: message.role,
        content: message.content,
        timestamp: message.createdAt.getTime(),
      };
      if (!message.generationId) return contextMessage;
      const generation = chat.getGeneration(message.generationId);
      if (!generation) return contextMessage;
      contextMessage.generation = {
        id: generation.id,
        provider: generation.provider,
        model: generation.model,
        api: generation.api,
        responseModel: generation.responseModel,
        responseId: generation.responseId,
        finishReason: generation.finishReason,
        usage: generation.usage,
        diagnostics: generation.diagnostics,
        timestamp: generation.createdAt.getTime(),
      };
      return contextMessage;
    }),
    tools,
    memory: chat.summary,
  });
}

function contextWindowForCompaction(
  requestTokens: number,
  maxOutputTokens: number,
): number {
  const contextWindowTokens = Math.ceil(
    (requestTokens * 1.5 + maxOutputTokens) / 0.9,
  );
  const policy = createAiContextCompactionPolicy(
    contextWindowTokens,
    maxOutputTokens,
  );
  if (
    requestTokens > policy.hardInputTokens ||
    requestTokens <= policy.triggerTokens
  ) {
    throw new Error("Could not create a proactive compaction test budget");
  }
  return contextWindowTokens;
}

function contextWindowForMandatoryCompaction(
  requestTokens: number,
  maxOutputTokens: number,
): number {
  const contextWindowTokens = Math.ceil(
    (requestTokens * 0.9 + maxOutputTokens) / 0.9,
  );
  const policy = createAiContextCompactionPolicy(
    contextWindowTokens,
    maxOutputTokens,
  );
  if (
    requestTokens <= policy.hardInputTokens ||
    requestTokens <= policy.triggerTokens
  ) {
    throw new Error("Could not create a mandatory compaction test budget");
  }
  return contextWindowTokens;
}

const delay = 10;

describe("MessagingService", () => {
  test("sendMessage", async () => {
    await orquestrator.clearDatabase();
    const phoneNumber = TestWhatsAppMessagingGateway.phoneNumber;
    await orquestrator.addAllowedNumber(phoneNumber);
    const user = await orquestrator.createUser({ phoneNumber });
    let chat =
      await orquestrator.messagingService.getChatByPhoneNumber(phoneNumber);
    expect(chat).toBeUndefined();
    await orquestrator.messagingService.receiveWhatsAppMessage(
      createReceiveMessage("User 1"),
      "sig",
    );
    await new Promise((r) => setTimeout(r, delay));
    chat =
      await orquestrator.messagingService.getChatByPhoneNumber(phoneNumber);
    expect(chat).toBeDefined();
    expect(chat?.idUser).toBe(user.id);
    expect(chat?.messages.length).toBe(2);
    const userMessage = chat?.messages[0];
    expect(userMessage?.text).toBe("User 1");
    expect(userMessage?.role).toBe(MessageRole.User);
    const responseMessage = chat?.messages[1];
    expect(responseMessage?.text).toBe("Response to: User 1");
    expect(responseMessage?.role).toBe(MessageRole.Assistant);
    expect(responseMessage?.turnId).toBe(userMessage?.id);
    await orquestrator.deliveryService.sendTextMessage(phoneNumber, "Bot 1");
    chat =
      await orquestrator.messagingService.getChatByPhoneNumber(phoneNumber);
    expect(chat).toBeDefined();
    expect(chat?.messages.length).toBe(3);
  });

  test("receiveMessage", async () => {
    await orquestrator.clearDatabase();
    const phoneNumber = TestWhatsAppMessagingGateway.phoneNumber;
    await orquestrator.addAllowedNumber(phoneNumber);
    let chat =
      await orquestrator.messagingService.getChatByPhoneNumber(phoneNumber);
    expect(chat).toBeUndefined();
    await orquestrator.messagingService.receiveWhatsAppMessage(
      createReceiveMessage("First message"),
      "sig",
    );
    await new Promise((r) => setTimeout(r, delay));
    chat =
      await orquestrator.messagingService.getChatByPhoneNumber(phoneNumber);
    expect(chat).toBeDefined();
    expect(chat?.idUser).toBeUndefined();
    expect(chat?.whatsAppAddress).toBe(phoneNumber);
    expect(chat?.messages.length).toBe(2);
    let userMessage = chat?.messages[0];
    expect(userMessage).toBeDefined();
    expect(userMessage?.text).toBe("First message");
    expect(userMessage?.role).toBe(MessageRole.User);
    let botMessage = chat?.messages[1];
    expect(botMessage).toBeDefined();
    expect(botMessage?.text).toContain("\ud83d\udc4b");
    expect(botMessage?.text).toMatch(/\/g\/[A-Za-z0-9_-]{22}/);
    expect(botMessage?.text).not.toContain(phoneNumber);

    const user = await orquestrator.createUser({ phoneNumber });
    await orquestrator.messagingService.receiveWhatsAppMessage(
      createReceiveMessage("Second duplicate message"),
      "sig",
    );
    await new Promise((r) => setTimeout(r, delay));
    await orquestrator.messagingService.receiveWhatsAppMessage(
      createReceiveMessage("Second duplicate message"),
      "sig",
    );
    await new Promise((r) => setTimeout(r, delay));
    const channelMessageId = userMessage?.channelMessageId;
    chat =
      await orquestrator.messagingService.getChatByPhoneNumber(phoneNumber);
    expect(chat).toBeDefined();
    expect(chat?.idUser).toBe(user.id);
    expect(chat?.whatsAppAddress).toBe(phoneNumber);
    expect(chat?.messages.length).toBe(4);
    userMessage = chat?.messages[2];
    expect(userMessage?.text).toBe("Second duplicate message");
    expect(userMessage?.channelMessageId).not.toBe(channelMessageId);
    botMessage = chat?.messages[3];
    expect(botMessage?.text).toBe("Response to: Second duplicate message");
  });

  test("anotherChatShouldBeCreatedWhenUserIsDeleted", async () => {
    await orquestrator.clearDatabase();
    const phoneNumber = TestWhatsAppMessagingGateway.phoneNumber;
    await orquestrator.addAllowedNumber(phoneNumber);
    await orquestrator.createUser({ phoneNumber });
    await orquestrator.messagingService.receiveWhatsAppMessage(
      createReceiveMessage("Message 1"),
      "sig",
    );
    await new Promise((r) => setTimeout(r, delay));
    let chat =
      await orquestrator.messagingService.getChatByPhoneNumber(phoneNumber);
    expect(chat).toBeDefined();
    expect(chat?.messages.length).toBe(2);
    await orquestrator.deleteUser(phoneNumber);
    chat =
      await orquestrator.messagingService.getChatByPhoneNumber(phoneNumber);
    expect(chat).toBeUndefined();
    await orquestrator.messagingService.receiveWhatsAppMessage(
      createReceiveMessage("New message 2"),
      "sig",
    );
    await new Promise((r) => setTimeout(r, delay));
    chat =
      await orquestrator.messagingService.getChatByPhoneNumber(phoneNumber);
    expect(chat).toBeDefined();
    expect(chat?.messages[0]).toBeDefined();
    expect(chat?.messages[0]?.text).toBe("New message 2");
  });

  test("shouldNotReceiveMessageIfNumberIsNotAllowed", async () => {
    await orquestrator.clearDatabase();
    const phoneNumber = TestWhatsAppMessagingGateway.phoneNumber;
    await orquestrator.messagingService.receiveWhatsAppMessage(
      createReceiveMessage("Message never reaches"),
      "sig",
    );
    await new Promise((r) => setTimeout(r, delay));
    let chat =
      await orquestrator.messagingService.getChatByPhoneNumber(phoneNumber);
    expect(chat).toBeUndefined();
    await orquestrator.addAllowedNumber(phoneNumber);
    await orquestrator.messagingService.receiveWhatsAppMessage(
      createReceiveMessage("Message never reaches"),
      "sig",
    );
    await new Promise((r) => setTimeout(r, delay));
    chat =
      await orquestrator.messagingService.getChatByPhoneNumber(phoneNumber);
    expect(chat).toBeDefined();
  });

  test("compaction does not trigger while the context fits the budget", async () => {
    await orquestrator.clearDatabase();
    const phoneNumber = TestWhatsAppMessagingGateway.phoneNumber;
    await orquestrator.addAllowedNumber(phoneNumber);
    await orquestrator.createUser({ phoneNumber });
    for (let i = 0; i < 10; i++) {
      await orquestrator.messagingService.receiveWhatsAppMessage(
        createReceiveMessage(`Message ${i}`),
        "sig",
      );
      await new Promise((r) => setTimeout(r, delay));
    }
    await new Promise((r) => setTimeout(r, 100));
    const chat =
      await orquestrator.messagingService.getChatByPhoneNumber(phoneNumber);
    expect(chat).toBeDefined();
    expect(chat?.messages.length).toBe(20);
    expect(chat?.summary).toBeUndefined();
    expect(chat?.getModelMessages().length).toBe(20);
  });

  test("compaction batches old turns before the hard budget is reached", async () => {
    await orquestrator.clearDatabase();
    const phoneNumber = TestWhatsAppMessagingGateway.phoneNumber;
    await orquestrator.addAllowedNumber(phoneNumber);
    await orquestrator.createUser({ phoneNumber });
    for (let i = 0; i < 10; i++) {
      await orquestrator.messagingService.receiveWhatsAppMessage(
        createReceiveMessage(`Message ${i}`),
        "sig",
      );
      await new Promise((r) => setTimeout(r, delay));
    }
    let chat =
      await orquestrator.messagingService.getChatByPhoneNumber(phoneNumber);
    expect(chat).toBeDefined();
    const aiGateway = orquestrator.aiGateway;
    const originalContextWindowTokens = aiGateway.contextWindowTokens;
    const initialSummaryCalls = aiGateway.summaryCalls;
    aiGateway.contextWindowTokens = contextWindowForCompaction(
      estimateCurrentRequest(chat as Chat, phoneNumber),
      aiGateway.maxOutputTokens,
    );
    try {
      await orquestrator.messagingService.receiveWhatsAppMessage(
        createReceiveMessage("Message over budget"),
        "sig",
      );
      await new Promise((r) => setTimeout(r, delay * 5));
      chat =
        await orquestrator.messagingService.getChatByPhoneNumber(phoneNumber);
      expect(chat?.summary).toBeDefined();
      expect(chat?.summary?.userProfile.join(" ")).toContain("Summary of");
      expect(chat?.summary?.durableFacts).toEqual([]);
      expect(chat?.summary).toBeInstanceOf(ConversationSummary);
      expect(chat?.summary?.compactedThroughSequence).toBeGreaterThan(0);
      expect(aiGateway.summaryCalls - initialSummaryCalls).toBe(1);
      expect(aiGateway.summaryRequests.at(-1)).toHaveLength(8);
      expect(chat?.messages.length).toBe(22);
      const modelMessageTexts = chat
        ?.getModelMessages()
        .map((item) => item.text);
      expect(modelMessageTexts).not.toContain("Message 0");
      expect(modelMessageTexts).not.toContain("Message 3");
      expect(modelMessageTexts).toContain("Message 4");
      expect(modelMessageTexts).toContain("Message 9");
      const lastMessage = chat?.messages[chat.messages.length - 1];
      expect(lastMessage?.text).toBe("Response to: Message over budget");
    } finally {
      aiGateway.contextWindowTokens = originalContextWindowTokens;
    }
  });

  test("compact commands summarize eligible turns without deleting messages", async () => {
    await orquestrator.clearDatabase();
    const user = await orquestrator.createUser({
      phoneNumber: "5511912345678",
    });
    const webAddress = user.email ?? "";
    const aiGateway = orquestrator.aiGateway;
    for (let i = 0; i < 10; i++) {
      await orquestrator.messagingService.receiveWebMessage(webAddress, {
        text: `Message ${i}`,
      });
    }
    const initialRequestCount = aiGateway.requests.length;
    const initialSummaryCalls = aiGateway.summaryCalls;

    await orquestrator.messagingService.receiveWebMessage(
      webAddress,
      { text: "/compact" },
      undefined,
      MessageLocale.En,
    );

    const chat = await orquestrator.messagingService.getChatByChannelAddress(
      webAddress,
      ChatChannel.Web,
    );
    expect(aiGateway.requests).toHaveLength(initialRequestCount);
    expect(aiGateway.summaryCalls - initialSummaryCalls).toBe(1);
    expect(aiGateway.summaryRequests.at(-1)).toHaveLength(8);
    expect(chat?.summary).toBeInstanceOf(ConversationSummary);
    expect(chat?.messages).toHaveLength(22);
    expect(chat?.messages.some((message) => message.text === "Message 0")).toBe(
      true,
    );
    expect(chat?.getModelMessages()).toHaveLength(12);
    expect(
      chat?.getModelMessages().map((message) => message.text),
    ).not.toContain("Message 0");
    expect(chat?.getModelMessages().map((message) => message.text)).toContain(
      "Message 4",
    );
    expect(chat?.messages.at(-2)).toMatchObject({
      role: MessageRole.User,
      audience: MessageAudience.Channel,
      content: {
        type: MessageContentType.Command,
        name: "compact",
      },
    });
    expect(chat?.messages.at(-1)).toMatchObject({
      role: MessageRole.Assistant,
      audience: MessageAudience.Channel,
    });
    expect(chat?.messages.at(-1)?.text).toContain("Conversation compacted");
  });

  test("compact commands report when no turns are eligible", async () => {
    await orquestrator.clearDatabase();
    const user = await orquestrator.createUser({
      phoneNumber: "5511912345678",
    });
    const webAddress = user.email ?? "";
    const initialSummaryCalls = orquestrator.aiGateway.summaryCalls;

    await orquestrator.messagingService.receiveWebMessage(
      webAddress,
      { text: "/compact" },
      undefined,
      MessageLocale.En,
    );

    const chat = await orquestrator.messagingService.getChatByChannelAddress(
      webAddress,
      ChatChannel.Web,
    );
    expect(orquestrator.aiGateway.summaryCalls).toBe(initialSummaryCalls);
    expect(chat?.summary).toBeUndefined();
    expect(chat?.messages).toHaveLength(2);
    expect(chat?.messages.at(-1)?.text).toContain("Nothing to compact yet");
    expect(chat?.getModelMessages()).toHaveLength(0);
  });

  test("proactive compaction failure falls back without truncating history", async () => {
    await orquestrator.clearDatabase();
    const phoneNumber = TestWhatsAppMessagingGateway.phoneNumber;
    await orquestrator.addAllowedNumber(phoneNumber);
    await orquestrator.createUser({ phoneNumber });
    for (let i = 0; i < 10; i++) {
      await orquestrator.messagingService.receiveWhatsAppMessage(
        createReceiveMessage(`Message ${i}`),
        "sig",
      );
      await new Promise((r) => setTimeout(r, delay));
    }
    let chat =
      await orquestrator.messagingService.getChatByPhoneNumber(phoneNumber);
    const aiGateway = orquestrator.aiGateway;
    const originalContextWindowTokens = aiGateway.contextWindowTokens;
    aiGateway.contextWindowTokens = contextWindowForCompaction(
      estimateCurrentRequest(chat as Chat, phoneNumber),
      aiGateway.maxOutputTokens,
    );
    aiGateway.summaryError = new ValidationException("malformed summary");
    const requestCount = aiGateway.requests.length;
    try {
      await orquestrator.messagingService.receiveWhatsAppMessage(
        createReceiveMessage("Message over budget"),
        "sig",
      );
      await new Promise((r) => setTimeout(r, delay * 5));
      chat =
        await orquestrator.messagingService.getChatByPhoneNumber(phoneNumber);
      expect(aiGateway.summaryCalls).toBeGreaterThan(0);
      expect(chat?.summary).toBeUndefined();
      expect(aiGateway.requests).toHaveLength(requestCount + 1);
      const lastMessage = chat?.messages[chat.messages.length - 1];
      expect(lastMessage?.text).toBe("Response to: Message over budget");
      expect(orquestrator.loggerGateway.events).toContainEqual(
        expect.objectContaining({
          name: "chat.compaction.failed",
          severity: LogSeverity.Warn,
          attributes: expect.objectContaining({
            "exception.message": "malformed summary",
          }),
        }),
      );
    } finally {
      aiGateway.summaryError = undefined;
      aiGateway.contextWindowTokens = originalContextWindowTokens;
    }
  });

  test("mandatory compaction failure stops without truncating history", async () => {
    await orquestrator.clearDatabase();
    const phoneNumber = TestWhatsAppMessagingGateway.phoneNumber;
    await orquestrator.addAllowedNumber(phoneNumber);
    await orquestrator.createUser({ phoneNumber });
    for (let i = 0; i < 10; i++) {
      await orquestrator.messagingService.receiveWhatsAppMessage(
        createReceiveMessage(`Message ${i}`),
        "sig",
      );
      await new Promise((r) => setTimeout(r, delay));
    }
    let chat =
      await orquestrator.messagingService.getChatByPhoneNumber(phoneNumber);
    const aiGateway = orquestrator.aiGateway;
    const originalContextWindowTokens = aiGateway.contextWindowTokens;
    aiGateway.contextWindowTokens = contextWindowForMandatoryCompaction(
      estimateCurrentRequest(chat as Chat, phoneNumber),
      aiGateway.maxOutputTokens,
    );
    aiGateway.summaryError = new ValidationException("malformed summary");
    const requestCount = aiGateway.requests.length;
    try {
      await orquestrator.messagingService.receiveWhatsAppMessage(
        createReceiveMessage("Message over hard budget"),
        "sig",
      );
      await new Promise((r) => setTimeout(r, delay * 5));
      chat =
        await orquestrator.messagingService.getChatByPhoneNumber(phoneNumber);
      expect(chat?.summary).toBeUndefined();
      expect(chat?.messages).toHaveLength(22);
      expect(aiGateway.requests).toHaveLength(requestCount);
      const lastMessage = chat?.messages[chat.messages.length - 1];
      expect(lastMessage?.text).toContain("malformed summary");
      expect(lastMessage?.audience).toBe(MessageAudience.Both);
      expect(orquestrator.loggerGateway.events.at(-1)).toMatchObject({
        name: "chat.response.failed",
        severity: LogSeverity.Warn,
        attributes: {
          "chat.channel": ChatChannel.WhatsApp,
          "exception.type": "ValidationException",
          "exception.message": "malformed summary",
        },
      });
    } finally {
      aiGateway.summaryError = undefined;
      aiGateway.contextWindowTokens = originalContextWindowTokens;
    }
  });

  test("a chat that already holds a tool result larger than the model answers again", async () => {
    await orquestrator.clearDatabase();
    const user = await orquestrator.createUser({
      phoneNumber: "5511912345678",
    });
    const webAddress = user.email ?? "";
    const aiGateway = orquestrator.aiGateway;
    const originalContextWindowTokens = aiGateway.contextWindowTokens;
    aiGateway.scriptedResponses = [
      {
        toolCalls: [
          {
            type: MessageContentType.ToolCall,
            callId: "call-1",
            name: "list_todos",
            arguments: { status: "Pending" },
          },
        ],
        finishReason: "tool_calls",
      },
    ];
    await orquestrator.messagingService.receiveWebMessage(webAddress, {
      text: "list my todos",
    });
    const oversized: ToolResultContent = {
      type: MessageContentType.ToolResult,
      callId: "call-1",
      outcome: {
        status: ToolResultStatus.Succeeded,
        data: { count: 1, todos: ["x".repeat(600_000)] },
      },
    };
    const { database } = orquestrator;
    await database.sql`
      UPDATE messages SET content = ${database.json(oversized)}
      WHERE role = ${MessageRole.Tool}
    `;
    aiGateway.contextWindowTokens = 256_000;
    const initialSummaryCalls = aiGateway.summaryCalls;
    try {
      const page = await orquestrator.messagingService.receiveWebMessage(
        webAddress,
        { text: "are you there?" },
      );
      const chat = page?.chat;
      expect(chat?.messages.at(-1)?.text).toBe("Response to: are you there?");
      expect(aiGateway.summaryCalls).toBe(initialSummaryCalls);
      expect(
        aiGateway.lastRequest?.messages.find(
          ({ content }) => content.type === MessageContentType.ToolResult,
        )?.content,
      ).toMatchObject({
        callId: "call-1",
        outcome: { data: { incomplete: expect.any(String) } },
      });
      const stored =
        await orquestrator.messagingService.getChatByChannelAddress(
          webAddress,
          ChatChannel.Web,
        );
      expect(
        stored?.messages.find(({ role }) => role === MessageRole.Tool)?.content,
      ).toEqual(oversized);
    } finally {
      aiGateway.contextWindowTokens = originalContextWindowTokens;
    }
  });

  test("receiveWebMessage returns the authoritative persisted Web chat", async () => {
    await orquestrator.clearDatabase();
    const user = await orquestrator.createUser({
      phoneNumber: "5511912345678",
    });
    const webAddress = user.email ?? "";
    await orquestrator.addAllowedWebId(webAddress);

    const incomingWebAddress = webAddress.toUpperCase();

    const page = await orquestrator.messagingService.receiveWebMessage(
      incomingWebAddress,
      {
        text: "Hello from web",
      },
    );
    const chat = page?.chat;
    expect(chat).toBeDefined();
    expect(chat?.channel).toBe(ChatChannel.Web);
    expect(chat?.webAddress).toBe(webAddress);
    expect(chat?.idUser).toBe(user.id);
    expect(chat?.messages.length).toBe(2);
    expect(chat?.messages[0]?.text).toBe("Hello from web");
    expect(chat?.messages[0]?.role).toBe(MessageRole.User);
    expect(chat?.messages[1]?.role).toBe(MessageRole.Assistant);
    expect(chat?.messages[1]?.text).toBe("Response to: Hello from web");
  });

  test("effort commands persist outside model context and configure later generations", async () => {
    await orquestrator.clearDatabase();
    const user = await orquestrator.createUser({
      phoneNumber: "5511912345678",
    });
    const webAddress = user.email ?? "";
    const aiGateway = orquestrator.aiGateway;
    const initialRequestCount = aiGateway.requests.length;

    await orquestrator.messagingService.receiveWebMessage(webAddress, {
      text: "/effort high",
    });

    let chat = await orquestrator.messagingService.getChatByChannelAddress(
      webAddress,
      ChatChannel.Web,
    );
    expect(aiGateway.requests).toHaveLength(initialRequestCount);
    expect(chat?.reasoningEffort).toBe(ReasoningEffort.High);
    expect(chat?.messages).toHaveLength(2);
    expect(chat?.messages[0]).toMatchObject({
      role: MessageRole.User,
      audience: MessageAudience.Channel,
      content: {
        type: MessageContentType.Command,
        raw: "/effort high",
        name: "effort",
        arguments: { level: "high" },
      },
    });
    expect(chat?.messages[1]).toMatchObject({
      role: MessageRole.Assistant,
      audience: MessageAudience.Channel,
    });
    expect(chat?.getModelMessages()).toHaveLength(0);

    aiGateway.scriptedResponses = [
      {
        items: [
          {
            type: MessageContentType.Reasoning,
            text: "durable trace",
            thinkingSignature: "thinking-signature",
          },
          {
            type: MessageContentType.Text,
            text: "careful answer",
            textSignature: "text-signature",
          },
        ],
        toolCalls: [],
        finishReason: "stop",
      },
    ];
    await orquestrator.messagingService.receiveWebMessage(webAddress, {
      text: "Think carefully",
    });

    chat = await orquestrator.messagingService.getChatByChannelAddress(
      webAddress,
      ChatChannel.Web,
    );
    const request = aiGateway.requests.at(-1);
    expect(request?.reasoningEffort).toBe(ReasoningEffort.High);
    expect(chat?.generations).toHaveLength(1);
    expect(chat?.generations[0]).toMatchObject({
      provider: "test",
      model: "test-model",
      reasoningEffort: ReasoningEffort.High,
      finishReason: "stop",
    });
    const reasoning = chat?.messages.find(
      (message) => message.content.type === MessageContentType.Reasoning,
    );
    const answer = chat?.messages.at(-1);
    expect(reasoning).toMatchObject({
      audience: MessageAudience.Model,
      generationId: chat?.generations[0]?.id,
      content: {
        text: "durable trace",
        thinkingSignature: "thinking-signature",
      },
    });
    expect(answer).toMatchObject({
      audience: MessageAudience.Both,
      generationId: chat?.generations[0]?.id,
      content: {
        text: "careful answer",
        textSignature: "text-signature",
      },
    });

    await orquestrator.messagingService.receiveWebMessage(webAddress, {
      text: "Use the answer without replaying its hidden trace",
    });

    const nextRequest = aiGateway.requests.at(-1);
    expect(
      nextRequest?.messages.some(
        (message) =>
          message.content.type === MessageContentType.Reasoning &&
          message.content.text === "durable trace",
      ),
    ).toBe(false);
  });

  test("WhatsApp effort commands use the shared command path", async () => {
    await orquestrator.clearDatabase();
    const phoneNumber = TestWhatsAppMessagingGateway.phoneNumber;
    await orquestrator.addAllowedNumber(phoneNumber);
    await orquestrator.createUser({ phoneNumber });
    const initialRequestCount = orquestrator.aiGateway.requests.length;

    await orquestrator.messagingService.receiveWhatsAppMessage(
      createReceiveMessage("/effort low"),
      "sig",
    );

    const chat =
      await orquestrator.messagingService.getChatByPhoneNumber(phoneNumber);
    expect(orquestrator.aiGateway.requests).toHaveLength(initialRequestCount);
    expect(chat?.reasoningEffort).toBe(ReasoningEffort.Low);
    expect(chat?.messages[0]?.content.type).toBe(MessageContentType.Command);
    expect(chat?.messages[1]?.text).toContain("low");
  });

  test("web effort commands use the requested locale", async () => {
    await orquestrator.clearDatabase();
    const user = await orquestrator.createUser({
      phoneNumber: "5511912345678",
    });
    const webAddress = user.email ?? "";

    await orquestrator.messagingService.receiveWebMessage(
      webAddress,
      { text: "/effort" },
      undefined,
      MessageLocale.En,
    );

    const chat = await orquestrator.messagingService.getChatByChannelAddress(
      webAddress,
      ChatChannel.Web,
    );
    expect(chat?.messages[1]?.text).toContain("Current reasoning effort");
    expect(chat?.messages[1]?.text).toContain("Available");
  });

  test("model commands persist a user selection without invoking AI", async () => {
    await orquestrator.clearDatabase();
    const aiGateway = orquestrator.aiGateway;
    const defaultModels = aiGateway.availableModels;
    const defaultEfforts = aiGateway.supportedReasoningEffortsByModel;
    const codexModel = { provider: "openai-codex", model: "codex-test" };
    aiGateway.availableModels = [aiGateway.getDefaultModel(), codexModel];
    aiGateway.supportedReasoningEffortsByModel = new Map([
      ["openai-codex/codex-test", [ReasoningEffort.Off]],
    ]);
    try {
      const user = await orquestrator.createUser({
        phoneNumber: "5511912345678",
      });
      const webAddress = user.email ?? "";
      const initialRequestCount = aiGateway.requests.length;

      await orquestrator.messagingService.receiveWebMessage(webAddress, {
        text: "/effort high",
      });
      await orquestrator.messagingService.receiveWebMessage(
        webAddress,
        { text: "/model" },
        undefined,
        MessageLocale.En,
      );
      await orquestrator.messagingService.receiveWebMessage(
        webAddress,
        { text: "/model nope" },
        undefined,
        MessageLocale.En,
      );
      await orquestrator.messagingService.receiveWebMessage(
        webAddress,
        { text: "/model codex-test" },
        undefined,
        MessageLocale.En,
      );

      let chat = await orquestrator.messagingService.getChatByChannelAddress(
        webAddress,
        ChatChannel.Web,
      );
      expect(aiGateway.requests).toHaveLength(initialRequestCount);
      expect(chat?.reasoningEffort).toBe(ReasoningEffort.Off);
      expect(chat?.getModelMessages()).toHaveLength(0);
      expect(chat?.messages.at(-1)?.text).toContain("Model set to codex-test");
      expect(chat?.messages.at(-1)?.text).not.toContain("openai-codex/");
      expect(chat?.messages.at(-1)?.text).toContain("reset to off");
      const [preference] = await orquestrator.database.sql<
        Array<{ provider_id: string; model_id: string }>
      >`
        SELECT provider_id, model_id
        FROM ai_model_preferences
        WHERE id_user = ${user.id}
      `;
      expect(preference).toEqual({
        provider_id: "openai-codex",
        model_id: "codex-test",
      });

      await orquestrator.messagingService.receiveWebMessage(webAddress, {
        text: "Use the selected model",
      });
      expect(aiGateway.requests.at(-1)?.model).toEqual(codexModel);
      chat = await orquestrator.messagingService.getChatByChannelAddress(
        webAddress,
        ChatChannel.Web,
      );
      expect(chat?.generations.at(-1)).toMatchObject(codexModel);
    } finally {
      aiGateway.availableModels = defaultModels;
      aiGateway.supportedReasoningEffortsByModel = defaultEfforts;
    }
  });

  test("model commands reject ambiguous model IDs", async () => {
    await orquestrator.clearDatabase();
    const aiGateway = orquestrator.aiGateway;
    const defaultModels = aiGateway.availableModels;
    aiGateway.availableModels = [
      { provider: "openai", model: "shared-model" },
      { provider: "openai-codex", model: "shared-model" },
    ];
    try {
      const user = await orquestrator.createUser({
        phoneNumber: "5511912345678",
      });
      const webAddress = user.email ?? "";

      await orquestrator.messagingService.receiveWebMessage(
        webAddress,
        { text: "/model shared-model" },
        undefined,
        MessageLocale.En,
      );

      const chat = await orquestrator.messagingService.getChatByChannelAddress(
        webAddress,
        ChatChannel.Web,
      );
      expect(chat?.messages.at(-1)?.text?.trim()).toBe(
        "Invalid model selection: shared-model. Current model: test-model. Available: shared-model.",
      );
      const preferences = await orquestrator.database.sql`
        SELECT provider_id, model_id
        FROM ai_model_preferences
        WHERE id_user = ${user.id}
      `;
      expect(preferences).toHaveLength(0);
    } finally {
      aiGateway.availableModels = defaultModels;
    }
  });

  test("model commands choose a supported effort for GLM-5.3", async () => {
    await orquestrator.clearDatabase();
    const aiGateway = orquestrator.aiGateway;
    const defaultModels = aiGateway.availableModels;
    const defaultEfforts = aiGateway.supportedReasoningEffortsByModel;
    const glmModel = { provider: "zai", model: "glm-5.3" };
    aiGateway.availableModels = [aiGateway.getDefaultModel(), glmModel];
    aiGateway.supportedReasoningEffortsByModel = new Map([
      [
        "zai/glm-5.3",
        [ReasoningEffort.Low, ReasoningEffort.High, ReasoningEffort.Max],
      ],
    ]);
    try {
      const user = await orquestrator.createUser({
        phoneNumber: "5511912345678",
      });
      const webAddress = user.email ?? "";

      await orquestrator.messagingService.receiveWebMessage(
        webAddress,
        { text: "/model glm-5.3" },
        undefined,
        MessageLocale.En,
      );

      const chat = await orquestrator.messagingService.getChatByChannelAddress(
        webAddress,
        ChatChannel.Web,
      );
      expect(chat?.reasoningEffort).toBe(ReasoningEffort.Low);
      expect(chat?.messages.at(-1)?.text).toContain("reset to low");
      const [preference] = await orquestrator.database.sql<
        Array<{ provider_id: string; model_id: string }>
      >`
        SELECT provider_id, model_id
        FROM ai_model_preferences
        WHERE id_user = ${user.id}
      `;
      expect(preference).toEqual({
        provider_id: "zai",
        model_id: "glm-5.3",
      });
    } finally {
      aiGateway.availableModels = defaultModels;
      aiGateway.supportedReasoningEffortsByModel = defaultEfforts;
    }
  });

  test("receiveWebMessage with buttonReply routes through web gateway", async () => {
    await orquestrator.clearDatabase();
    const user = await orquestrator.createUser({
      phoneNumber: "5511912345678",
    });
    const webAddress = user.email ?? "";
    await orquestrator.addAllowedWebId(webAddress);

    await orquestrator.messagingService.receiveWebMessage(webAddress, {
      buttonReply: "Yes",
    });
    await new Promise((r) => setTimeout(r, delay));

    const chat = await orquestrator.messagingService.getChatByChannelAddress(
      webAddress,
      ChatChannel.Web,
    );
    expect(chat).toBeDefined();
    expect(chat?.channel).toBe(ChatChannel.Web);
    expect(chat?.messages[0]?.buttonReply).toBe("Yes");
    expect(chat?.messages[0]?.role).toBe(MessageRole.User);
  });

  test("receiveWebMessage accepts web addresses without an allowlist row", async () => {
    await orquestrator.clearDatabase();
    const user = await orquestrator.createUser({
      phoneNumber: "5511912345678",
    });
    const webAddress = user.email ?? "";
    await orquestrator.messagingService.receiveWebMessage(webAddress, {
      text: "web message",
    });
    await new Promise((r) => setTimeout(r, delay));
    const chat = await orquestrator.messagingService.getChatByChannelAddress(
      webAddress,
      ChatChannel.Web,
    );
    expect(chat).toBeDefined();
    expect(chat?.messages[0]?.text).toBe("web message");
  });

  test("receiveWebMessage rejects invalid payloads through the gateway", async () => {
    await expect(
      orquestrator.messagingService.receiveWebMessage("5511912345678", {
        text: 123,
      }),
    ).rejects.toThrow(ValidationException);
  });

  test("Google sign-in links the WhatsApp chat and confirms it", async () => {
    await orquestrator.clearDatabase();
    const phoneNumber = TestWhatsAppMessagingGateway.phoneNumber;
    await orquestrator.addAllowedNumber(phoneNumber);

    await orquestrator.messagingService.receiveWhatsAppMessage(
      createReceiveMessage("WhatsApp history"),
      "sig",
    );
    const state = await createAppGoogleLoginState(
      orquestrator.authService,
      phoneNumber,
    );
    await orquestrator.accountsService.completeGoogleSignIn(state, "rightCode");

    const user = await orquestrator.authService.getUserByEmail(
      "savegooglecredentials@example.com",
    );
    const chat = await orquestrator.messagingService.getChatByChannelAddress(
      user?.email ?? "",
      ChatChannel.Web,
    );
    expect(chat?.idUser).toBe(user?.id);
    expect(chat?.webAddress).toBe(user?.email);
    expect(chat?.messages[0]?.text).toBe("WhatsApp history");
    expect(chat?.messages[2]?.text).toBe(
      MessageLoader.getMessage(MessageTemplate.SignedIn),
    );
    await orquestrator.messagingService.receiveWebMessage(user?.email ?? "", {
      text: "Web follow-up",
    });
    await new Promise((r) => setTimeout(r, delay));
    const updatedChat =
      await orquestrator.messagingService.getChatByChannelAddress(
        user?.email ?? "",
        ChatChannel.Web,
      );
    expect(updatedChat?.id).toBe(chat?.id);
    expect(updatedChat?.messages[3]?.text).toBe("Web follow-up");
    expect(updatedChat?.messages[4]?.text).toBe("Response to: Web follow-up");

    await orquestrator.messagingService.receiveWhatsAppMessage(
      createReceiveMessage("WhatsApp follow-up"),
      "sig",
    );
    await new Promise((r) => setTimeout(r, delay));
    const whatsAppChat =
      await orquestrator.messagingService.getChatByChannelAddress(
        phoneNumber,
        ChatChannel.WhatsApp,
      );
    expect(whatsAppChat?.id).toBe(chat?.id);
    expect(whatsAppChat?.messages[5]?.text).toBe("WhatsApp follow-up");
  });

  test("web Google sign-in links existing user chats", async () => {
    await orquestrator.clearDatabase();
    const phoneNumber = TestWhatsAppMessagingGateway.phoneNumber;
    const email = "savegooglecredentials@example.com";
    const user = new User("Web Sync User", phoneNumber, email);
    user.createGoogleCredential("access", "refresh", 3600);
    await orquestrator.authService.createUser(user);
    await orquestrator.addAllowedNumber(phoneNumber);
    await orquestrator.messagingService.listenToMessage({
      fromAddress: phoneNumber,
      channelMessageId: uuidv4(),
      channel: ChatChannel.WhatsApp,
      text: "existing chat",
    });
    const chat =
      await orquestrator.messagingService.getChatByPhoneNumber(phoneNumber);

    await orquestrator.accountsService.completeWebGoogleSignIn("rightCode");

    const syncedChat =
      await orquestrator.messagingService.getChatByChannelAddress(
        email,
        ChatChannel.Web,
      );
    expect(syncedChat?.id).toBe(chat?.id);
    expect(syncedChat?.webAddress).toBe(email);
  });

  test("sendTextMessage persists messages for Web recipients", async () => {
    await orquestrator.clearDatabase();
    const user = await orquestrator.createUser({
      phoneNumber: TestWhatsAppMessagingGateway.phoneNumber,
    });
    const webAddress = user.email ?? "";
    await orquestrator.addAllowedWebId(webAddress);

    await orquestrator.messagingService.receiveWebMessage(webAddress, {
      text: "seed web chat",
    });
    await new Promise((r) => setTimeout(r, delay));

    await orquestrator.deliveryService.sendTextMessage(
      { channel: ChatChannel.Web, toAddress: webAddress },
      "Forced web",
    );

    const chat = await orquestrator.messagingService.getChatByChannelAddress(
      webAddress,
      ChatChannel.Web,
    );
    expect(chat?.messages.at(-1)?.text).toBe("Forced web");
  });

  test("receiveWhatsAppMessage rejects invalid signatures", async () => {
    const gateway = orquestrator.whatsAppMessagingGateway;
    const validateSignature = gateway.validateSignature;
    gateway.validateSignature = () => false;

    await expect(
      orquestrator.messagingService.receiveWhatsAppMessage(
        createReceiveMessage("blocked"),
        "sig",
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    gateway.validateSignature = validateSignature;
  });

  test("receiveWhatsAppMessage ignores payloads when the gateway returns nothing", async () => {
    await orquestrator.clearDatabase();
    const phoneNumber = TestWhatsAppMessagingGateway.phoneNumber;
    await orquestrator.addAllowedNumber(phoneNumber);

    const gateway = orquestrator.whatsAppMessagingGateway;
    const receiveWhatsAppMessage = gateway.receiveWhatsAppMessage;
    gateway.receiveWhatsAppMessage = () => undefined;

    await orquestrator.messagingService.receiveWhatsAppMessage(
      createReceiveMessage("ignored"),
      "sig",
    );

    const chat =
      await orquestrator.messagingService.getChatByPhoneNumber(phoneNumber);
    expect(chat).toBeUndefined();

    gateway.receiveWhatsAppMessage = receiveWhatsAppMessage;
  });

  test("receiveWebMessage with audio returns the persisted transcript", async () => {
    await orquestrator.clearDatabase();
    const user = await orquestrator.createUser({
      phoneNumber: "5511912345678",
    });
    const webAddress = user.email ?? "";
    await orquestrator.addAllowedWebId(webAddress);

    const page = await orquestrator.messagingService.receiveWebMessage(
      webAddress,
      {
        audioBuffer: Buffer.from("audio-content"),
        mimeType: "audio/mp4; codecs=mp4a.40.2",
      },
    );
    const chat = page?.chat;
    expect(chat?.messages).toHaveLength(3);
    expect(chat?.messages[0]?.content.type).toBe(MessageContentType.Audio);
    expect(chat?.messages[0]?.transcript).toBe(
      "This is a mock transcript for testing purposes.",
    );
    expect(chat?.messages[0]?.mediaUrl).toContain(
      `https://test-storage.example.com/audio/${chat?.id}/`,
    );
    expect(chat?.messages[0]?.mimeType).toBe("audio/mp4; codecs=mp4a.40.2");
    expect(chat?.messages[1]?.text).not.toBeUndefined();
    expect(chat?.messages[1]?.audience).toBe(MessageAudience.Channel);
    expect(chat?.messages[1]?.turnId).not.toBe(chat?.messages[0]?.turnId);
    expect(chat?.messages[2]?.turnId).toBe(chat?.messages[0]?.turnId);
    expect(chat?.getModelMessages().map((m) => m.id)).not.toContain(
      chat?.messages[1]?.id,
    );
    expect(chat?.messages[2]?.text).toBe(
      "Response to: This is a mock transcript for testing purposes.",
    );

    const transcripts = await orquestrator.getTranscripts(webAddress);
    expect(transcripts).toHaveLength(1);
    expect(transcripts[0]?.transcript).toBe(
      "This is a mock transcript for testing purposes.",
    );
    expect(transcripts[0]?.mimeType).toBe("audio/mp4; codecs=mp4a.40.2");
    expect(transcripts[0]?.mediaUrl).toContain(
      `https://test-storage.example.com/audio/${chat?.id}/`,
    );
  });

  test("respondToMessage returns early for incomplete audio messages", async () => {
    const chat = new Chat();
    chat.setChannelAddress(ChatChannel.WhatsApp, "5511912345678");
    const message = new Message({
      idChat: chat.id,
      role: MessageRole.User,
      audience: MessageAudience.Both,
      content: { type: MessageContentType.Audio, mimeType: "audio/ogg" },
    });

    await expect(
      orquestrator.messagingService.respondToMessage(
        chat,
        message,
        ChatChannel.WhatsApp,
      ),
    ).resolves.toBeUndefined();
  });

  test("sendButtonReplyMessage persists messages for Web recipients", async () => {
    await orquestrator.clearDatabase();
    const user = await orquestrator.createUser({
      phoneNumber: TestWhatsAppMessagingGateway.phoneNumber,
    });
    const webAddress = user.email ?? "";
    await orquestrator.addAllowedWebId(webAddress);

    await orquestrator.messagingService.receiveWebMessage(webAddress, {
      text: "seed",
    });
    await new Promise((r) => setTimeout(r, delay));

    await orquestrator.deliveryService.sendButtonReplyMessage(
      { channel: ChatChannel.Web, toAddress: webAddress },
      "Pick one",
      ["Yes", "No"],
    );

    const chat = await orquestrator.messagingService.getChatByChannelAddress(
      webAddress,
      ChatChannel.Web,
    );
    expect(chat?.messages.at(-1)).toMatchObject({
      text: "Pick one",
      buttonReplyOptions: ["Yes", "No"],
    });
  });

  test("messaging operations requiring a chat throw when none exists", async () => {
    await orquestrator.clearDatabase();

    await expect(
      orquestrator.deliveryService.sendTextMessage("5511912345678", "missing"),
    ).rejects.toBeInstanceOf(ValidationException);
    await expect(
      orquestrator.deliveryService.sendButtonReplyMessage(
        "5511912345678",
        "missing",
        ["A"],
      ),
    ).rejects.toBeInstanceOf(ValidationException);
    await expect(
      orquestrator.accountsService.deleteChat("5511912345678"),
    ).rejects.toBeInstanceOf(ValidationException);
  });

  test("deleteChat hides the chat and validateWebhook rejects invalid tokens", async () => {
    await orquestrator.clearDatabase();
    const phoneNumber = TestWhatsAppMessagingGateway.phoneNumber;
    await orquestrator.addAllowedNumber(phoneNumber);
    await orquestrator.createUser({ phoneNumber });
    await orquestrator.messagingService.receiveWhatsAppMessage(
      createReceiveMessage("Delete me"),
      "sig",
    );
    await new Promise((r) => setTimeout(r, delay));

    await orquestrator.accountsService.deleteChat(phoneNumber);
    expect(
      await orquestrator.messagingService.getChatByPhoneNumber(phoneNumber),
    ).toBeUndefined();

    const gateway = orquestrator.whatsAppMessagingGateway;
    const validateWebhook = gateway.validateWebhook;
    gateway.validateWebhook = () => false;

    expect(() =>
      orquestrator.messagingService.validateWebhook("subscribe", "bad-token"),
    ).toThrow(ValidationException);

    gateway.validateWebhook = validateWebhook;
  });

  test("delivery rejects an unsupported chat channel", async () => {
    expect(() =>
      orquestrator.deliveryService.gatewayFor("unsupported" as ChatChannel),
    ).toThrow(ValidationException);
  });

  test("respondToMessage sends interactive buttons when the AI requests them", async () => {
    await orquestrator.clearDatabase();
    const user = await orquestrator.createUser({
      phoneNumber: "5511912345678",
    });
    const webAddress = user.email ?? "";
    await orquestrator.addAllowedWebId(webAddress);

    const aiGateway = orquestrator.aiGateway;
    aiGateway.scriptedResponses = [
      {
        content: { type: "button", text: "Choose", options: ["A", "B"] },
        toolCalls: [],
        finishReason: "stop",
      },
    ];

    const page = await orquestrator.messagingService.receiveWebMessage(
      webAddress,
      {
        text: "Need choices",
      },
    );
    const chat = page?.chat;
    expect(chat?.messages.at(-1)).toMatchObject({
      text: "Choose",
      buttonReplyOptions: ["A", "B"],
    });
  });

  test("tool calls persist before execution and results feed the follow-up call", async () => {
    await orquestrator.clearDatabase();
    const user = await orquestrator.createUser({
      phoneNumber: "5511912345678",
    });
    const webAddress = user.email ?? "";
    const aiGateway = orquestrator.aiGateway;
    aiGateway.requests = [];
    aiGateway.scriptedResponses = [
      {
        items: [
          {
            type: MessageContentType.Reasoning,
            text: "Find the pending todos",
          },
          {
            type: MessageContentType.ToolCall,
            callId: "call-1",
            name: "list_todos",
            arguments: { status: "Pending" },
          },
        ],
        toolCalls: [],
        finishReason: "tool_calls",
      },
    ];

    await orquestrator.messagingService.receiveWebMessage(webAddress, {
      text: "list my todos",
    });
    await new Promise((r) => setTimeout(r, delay));

    const chat = await orquestrator.messagingService.getChatByChannelAddress(
      webAddress,
      ChatChannel.Web,
    );
    expect(chat?.messages).toHaveLength(5);
    const userMessage = chat?.messages[0];
    const toolCallMessage = chat?.messages.find(
      (message) => message.content.type === MessageContentType.ToolCall,
    );
    expect(toolCallMessage?.role).toBe(MessageRole.Assistant);
    expect(toolCallMessage?.audience).toBe(MessageAudience.Model);
    expect(toolCallMessage?.turnId).toBe(userMessage?.id);
    expect(toolCallMessage?.content).toMatchObject({
      type: MessageContentType.ToolCall,
      callId: "call-1",
      name: "list_todos",
    });
    const toolResultMessage = chat?.messages.find(
      (message) => message.content.type === MessageContentType.ToolResult,
    );
    expect(toolResultMessage?.role).toBe(MessageRole.Tool);
    expect(toolResultMessage?.turnId).toBe(userMessage?.id);
    expect(toolResultMessage?.content).toMatchObject({
      type: MessageContentType.ToolResult,
      callId: "call-1",
      outcome: { status: ToolResultStatus.Succeeded, data: { count: 0 } },
    });
    expect(chat?.messages.at(-1)?.role).toBe(MessageRole.Assistant);
    expect(chat?.messages.at(-1)?.text).toBeDefined();

    const followUp = aiGateway.requests[aiGateway.requests.length - 1];
    expect(
      followUp?.messages.some(
        (m) => m.content.type === MessageContentType.ToolCall,
      ),
    ).toBe(true);
    expect(
      followUp?.messages.some(
        (m) => m.content.type === MessageContentType.ToolResult,
      ),
    ).toBe(true);
    expect(
      followUp?.messages.some(
        (m) =>
          m.content.type === MessageContentType.Reasoning &&
          m.content.text === "Find the pending todos",
      ),
    ).toBe(true);

    expect(chat?.getChannelMessages()).toHaveLength(2);
    expect(chat?.toJSON().messages).toHaveLength(2);
  });

  test("a provider that never answers ends the turn with an error message", async () => {
    await orquestrator.clearDatabase();
    const user = await orquestrator.createUser({
      phoneNumber: "5511912345678",
    });
    const webAddress = user.email ?? "";
    const deadline = new AbortController();
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(deadline.signal);
    const aiGateway: AiChatGateway = orquestrator.aiGateway;
    const complete = vi.spyOn(aiGateway, "complete").mockImplementation(
      (_request, _onProgress, signal) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener("abort", () =>
            reject(new ValidationException("The provider did not answer")),
          );
          deadline.abort();
        }),
    );
    try {
      const page = await orquestrator.messagingService.receiveWebMessage(
        webAddress,
        { text: "hello" },
      );
      const chat = page?.chat;
      expect(chat?.messages).toHaveLength(2);
      expect(chat?.messages.at(-1)?.text).toContain("Algo deu errado");
    } finally {
      timeout.mockRestore();
      complete.mockRestore();
    }
  });

  test.each([
    {
      outcome: "saved a note",
      call: {
        name: "create_note",
        arguments: { name: "Ideas", markdown: "# Ideas" },
      },
      expected: MessageTemplate.ReplyFailedAfterWrite,
    },
    {
      outcome: "refused to save a note",
      call: { name: "create_note", arguments: {} },
      expected: MessageTemplate.UnexpectedError,
    },
    {
      outcome: "only read",
      call: { name: "list_todos", arguments: { status: "Pending" } },
      expected: MessageTemplate.UnexpectedError,
    },
  ])(
    "a turn that failed after it $outcome sends $expected",
    async ({ call, expected }) => {
      await orquestrator.clearDatabase();
      const user = await orquestrator.createUser({
        phoneNumber: "5511912345678",
      });
      const aiGateway = orquestrator.aiGateway;
      aiGateway.scriptedResponses = [
        {
          toolCalls: [
            { type: MessageContentType.ToolCall, callId: "call-1", ...call },
          ],
          finishReason: "tool_calls",
        },
        { toolCalls: [], finishReason: "stop" },
      ];
      const page = await orquestrator.messagingService.receiveWebMessage(
        user.email ?? "",
        { text: "do it" },
      );
      const chat = page?.chat;
      expect(chat?.messages.at(-1)?.text).toContain(
        MessageLoader.getMessage(expected).trim(),
      );
    },
  );

  test("a turn that failed before the result of a write was recorded says the action may be done", async () => {
    await orquestrator.clearDatabase();
    const user = await orquestrator.createUser({
      phoneNumber: "5511912345678",
    });
    orquestrator.aiGateway.scriptedResponses = [
      {
        toolCalls: [
          {
            type: MessageContentType.ToolCall,
            callId: "call-read",
            name: "list_todos",
            arguments: { status: "Pending" },
          },
          {
            type: MessageContentType.ToolCall,
            callId: "call-write",
            name: "create_note",
            arguments: { name: "Ideas", markdown: "# Ideas" },
          },
        ],
        finishReason: "tool_calls",
      },
    ];
    const createMessage = ChatRepository.prototype.createMessage;
    let failed = false;
    const spy = vi
      .spyOn(ChatRepository.prototype, "createMessage")
      .mockImplementation(function (this: ChatRepository, message, sql) {
        if (!failed && message.content.type === MessageContentType.ToolResult) {
          failed = true;
          return Promise.reject(new Error("connection terminated"));
        }
        return createMessage.call(this, message, sql);
      });
    try {
      const page = await orquestrator.messagingService.receiveWebMessage(
        user.email ?? "",
        { text: "do it" },
      );
      const chat = page?.chat;
      expect(failed).toBe(true);
      expect(chat?.messages.at(-1)?.text).toContain(
        MessageLoader.getMessage(MessageTemplate.ReplyFailedAfterWrite).trim(),
      );
    } finally {
      spy.mockRestore();
    }
  });

  test("web responses publish reasoning and persisted tool lifecycle progress", async () => {
    await orquestrator.clearDatabase();
    const user = await orquestrator.createUser({
      phoneNumber: "5511912345678",
    });
    const webAddress = user.email ?? "";
    const aiGateway = orquestrator.aiGateway;
    aiGateway.scriptedResponses = [
      {
        items: [
          {
            type: MessageContentType.Reasoning,
            text: "Inspect the pending todos",
          },
          {
            type: MessageContentType.ToolCall,
            callId: "call-progress",
            name: "list_todos",
            arguments: { status: "Pending" },
          },
        ],
        toolCalls: [],
        finishReason: "tool_calls",
      },
    ];
    const progress: Array<{ type: string; [key: string]: unknown }> = [];

    await orquestrator.messagingService.receiveWebMessage(
      webAddress,
      {
        text: "show my pending todos",
        clientMessageId: crypto.randomUUID(),
      },
      (event) => progress.push(event),
    );

    expect(progress).toEqual([
      {
        type: "reasoningDelta",
        round: 1,
        contentIndex: 0,
        delta: "Inspect the pending todos",
      },
      {
        type: "toolCall",
        round: 1,
        contentIndex: 1,
        callId: "call-progress",
        name: "list_todos",
        arguments: { status: "Pending" },
      },
      {
        type: "toolResult",
        round: 1,
        callId: "call-progress",
        name: "list_todos",
        outcome: {
          status: ToolResultStatus.Succeeded,
          data: { count: 0, todos: [] },
        },
      },
    ]);
  });

  test("unknown tools and malformed arguments become persisted failed results", async () => {
    await orquestrator.clearDatabase();
    const user = await orquestrator.createUser({
      phoneNumber: "5511912345678",
    });
    const webAddress = user.email ?? "";
    const aiGateway = orquestrator.aiGateway;
    aiGateway.scriptedResponses = [
      {
        toolCalls: [
          {
            type: MessageContentType.ToolCall,
            callId: "call-unknown",
            name: "does_not_exist",
            arguments: {},
          },
          {
            type: MessageContentType.ToolCall,
            callId: "call-malformed",
            name: "list_todos",
            arguments: "{not json",
          },
        ],
        finishReason: "tool_calls",
      },
    ];

    await orquestrator.messagingService.receiveWebMessage(webAddress, {
      text: "break the tools",
    });
    await new Promise((r) => setTimeout(r, delay));

    const chat = await orquestrator.messagingService.getChatByChannelAddress(
      webAddress,
      ChatChannel.Web,
    );
    expect(chat?.messages).toHaveLength(6);
    const turnId = chat?.messages[0]?.turnId ?? "";
    expect(chat?.getToolResult(turnId, "call-unknown")?.content).toMatchObject({
      type: MessageContentType.ToolResult,
      outcome: { status: ToolResultStatus.Failed, code: "UnknownTool" },
    });
    expect(
      chat?.getToolResult(turnId, "call-malformed")?.content,
    ).toMatchObject({
      type: MessageContentType.ToolResult,
      outcome: { status: ToolResultStatus.Failed, code: "InvalidArguments" },
    });
    expect(chat?.messages[5]?.role).toBe(MessageRole.Assistant);
    expect(chat?.messages[5]?.audience).toBe(MessageAudience.Both);
  });

  test("an options reply with a button label WhatsApp refuses goes back to the model and the corrected one reaches the user", async () => {
    await orquestrator.clearDatabase();
    const user = await orquestrator.createUser({
      phoneNumber: "5511912345678",
    });
    const webAddress = user.email ?? "";
    const aiGateway = orquestrator.aiGateway;
    aiGateway.scriptedResponses = [
      {
        toolCalls: [
          {
            type: MessageContentType.ToolCall,
            callId: "call-reply",
            name: "reply_with_options",
            arguments: {
              message: "Quer marcar a Academia como paga?",
              options: ["Sim, marcar como paga", "Não"],
            },
          },
        ],
        finishReason: "tool_calls",
      },
      {
        content: {
          type: MessageContentType.Button,
          text: "Quer marcar a Academia como paga?",
          options: ["Sim", "Não"],
        },
        toolCalls: [],
        finishReason: "stop",
      },
    ];

    await orquestrator.messagingService.receiveWebMessage(webAddress, {
      text: "paguei a academia",
    });
    await new Promise((r) => setTimeout(r, delay));

    const chat = await orquestrator.messagingService.getChatByChannelAddress(
      webAddress,
      ChatChannel.Web,
    );
    const turnId = chat?.messages[0]?.turnId ?? "";
    expect(chat?.getToolResult(turnId, "call-reply")?.content).toMatchObject({
      type: MessageContentType.ToolResult,
      outcome: {
        status: ToolResultStatus.Failed,
        code: "InvalidArguments",
        message:
          "Invalid arguments for reply_with_options: options.0: A button label has at most 20 characters",
      },
    });
    expect(
      aiGateway.lastRequest?.messages.map((message) => message.content),
    ).toContainEqual(chat?.getToolResult(turnId, "call-reply")?.content);
    expect(chat?.messages.at(-1)?.content).toEqual({
      type: MessageContentType.Button,
      text: "Quer marcar a Academia como paga?",
      options: ["Sim", "Não"],
    });
    expect(chat?.messages.at(-1)?.audience).toBe(MessageAudience.Both);
  });

  test("persisted results prevent duplicate execution and unknown outcomes are not retried", async () => {
    await orquestrator.clearDatabase();
    const user = await orquestrator.createUser({
      phoneNumber: "5511912345678",
    });
    const webAddress = user.email ?? "";
    const aiGateway = orquestrator.aiGateway;
    const service = { aiToolService: orquestrator.aiToolService };
    const execute = service.aiToolService.execute;
    let executions = 0;
    service.aiToolService.execute = async (call) => {
      executions++;
      return {
        type: MessageContentType.ToolResult,
        callId: call.callId,
        outcome: {
          status: ToolResultStatus.Unknown,
          code: "UnconfirmedOutcome",
          message: "confirmation lost",
        },
      };
    };
    aiGateway.scriptedResponses = [
      {
        toolCalls: [
          {
            type: MessageContentType.ToolCall,
            callId: "call-dup",
            name: "add_transaction",
            arguments: { type: "Expense", user_message: "50", value: 50 },
          },
        ],
        finishReason: "tool_calls",
      },
      {
        toolCalls: [
          {
            type: MessageContentType.ToolCall,
            callId: "call-dup",
            name: "add_transaction",
            arguments: { type: "Expense", user_message: "50", value: 50 },
          },
        ],
        finishReason: "tool_calls",
      },
    ];

    try {
      await orquestrator.messagingService.receiveWebMessage(webAddress, {
        text: "add 50",
      });
      await new Promise((r) => setTimeout(r, delay));

      const chat = await orquestrator.messagingService.getChatByChannelAddress(
        webAddress,
        ChatChannel.Web,
      );
      expect(executions).toBe(1);
      const turnId = chat?.messages[0]?.turnId ?? "";
      const results = chat?.messages.filter(
        (m) =>
          m.content.type === MessageContentType.ToolResult &&
          m.content.callId === "call-dup",
      );
      expect(results).toHaveLength(1);
      expect(chat?.getToolResult(turnId, "call-dup")?.content).toMatchObject({
        type: MessageContentType.ToolResult,
        outcome: { status: ToolResultStatus.Unknown },
      });
    } finally {
      service.aiToolService.execute = execute;
    }
  });

  test("multiple tool calls persist in provider order before executing", async () => {
    await orquestrator.clearDatabase();
    const user = await orquestrator.createUser({
      phoneNumber: "5511912345678",
    });
    const webAddress = user.email ?? "";
    const aiGateway = orquestrator.aiGateway;
    aiGateway.scriptedResponses = [
      {
        toolCalls: [
          {
            type: MessageContentType.ToolCall,
            callId: "call-a",
            name: "list_todos",
            arguments: { status: "Pending" },
          },
          {
            type: MessageContentType.ToolCall,
            callId: "call-b",
            name: "list_todos",
            arguments: { status: "Completed" },
          },
        ],
        finishReason: "tool_calls",
      },
    ];

    await orquestrator.messagingService.receiveWebMessage(webAddress, {
      text: "list everything",
    });
    await new Promise((r) => setTimeout(r, delay));

    const chat = await orquestrator.messagingService.getChatByChannelAddress(
      webAddress,
      ChatChannel.Web,
    );
    const kinds = chat?.messages.map((m) => {
      if (m.content.type === MessageContentType.ToolCall)
        return `call:${m.content.callId}`;
      if (m.content.type === MessageContentType.ToolResult)
        return `result:${m.content.callId}`;
      return m.content.type;
    });
    expect(kinds).toEqual([
      "text",
      "call:call-a",
      "call:call-b",
      "result:call-a",
      "result:call-b",
      "text",
    ]);
  });

  test("the maximum tool-round limit terminates the loop with a safe reply", async () => {
    await orquestrator.clearDatabase();
    const user = await orquestrator.createUser({
      phoneNumber: "5511912345678",
    });
    const webAddress = user.email ?? "";
    const aiGateway = orquestrator.aiGateway;
    const expectedMaximumToolRounds = 8;
    aiGateway.scriptedResponses = Array.from(
      { length: expectedMaximumToolRounds + 2 },
      (_, i) => ({
        toolCalls: [
          {
            type: MessageContentType.ToolCall,
            callId: `call-${i}`,
            name: "list_todos",
            arguments: { status: "Pending" },
          },
        ],
        finishReason: "tool_calls",
      }),
    );

    await orquestrator.messagingService.receiveWebMessage(webAddress, {
      text: "never finish",
    });
    await new Promise((r) => setTimeout(r, delay * 5));

    const chat = await orquestrator.messagingService.getChatByChannelAddress(
      webAddress,
      ChatChannel.Web,
    );
    const toolCallCount = chat?.messages.filter(
      (m) => m.content.type === MessageContentType.ToolCall,
    ).length;
    expect(toolCallCount).toBe(expectedMaximumToolRounds);
    const lastMessage = chat?.messages[chat.messages.length - 1];
    expect(lastMessage?.role).toBe(MessageRole.Assistant);
    expect(lastMessage?.text).toContain("limite de operações");
    aiGateway.scriptedResponses = [];
  });

  test("create_todos binds created todos to the source message", async () => {
    await orquestrator.clearDatabase();
    const user = await orquestrator.createUser({
      phoneNumber: "5511912345678",
    });
    const webAddress = user.email ?? "";
    const aiGateway = orquestrator.aiGateway;
    aiGateway.scriptedResponses = [
      {
        toolCalls: [
          {
            type: MessageContentType.ToolCall,
            callId: "call-todo",
            name: "create_todos",
            arguments: {
              todos: [{ name: "Buy milk", status: "Pending" }],
            },
          },
        ],
        finishReason: "tool_calls",
      },
    ];

    await orquestrator.messagingService.receiveWebMessage(webAddress, {
      text: "remember to buy milk",
    });
    await new Promise((r) => setTimeout(r, delay));

    const chat = await orquestrator.messagingService.getChatByChannelAddress(
      webAddress,
      ChatChannel.Web,
    );
    const todos = await orquestrator.todoService.listTodos(user.id, {});
    expect(todos).toHaveLength(1);
    expect(todos[0]?.name).toBe("Buy milk");
    expect(todos[0]?.idSourceMessage).toBe(chat?.messages[0]?.id);
    const turnId = chat?.messages[0]?.turnId ?? "";
    expect(chat?.getToolResult(turnId, "call-todo")?.content).toMatchObject({
      type: MessageContentType.ToolResult,
      outcome: { status: ToolResultStatus.Succeeded },
    });
  });

  test("create_note binds the Markdown note to the source message", async () => {
    await orquestrator.clearDatabase();
    const user = await orquestrator.createUser({
      phoneNumber: "5511912345678",
    });
    const webAddress = user.email ?? "";
    const aiGateway = orquestrator.aiGateway;
    aiGateway.scriptedResponses = [
      {
        toolCalls: [
          {
            type: MessageContentType.ToolCall,
            callId: "call-note",
            name: "create_note",
            arguments: {
              name: "Editor idea",
              markdown: "# Idea\n\nBuild a Markdown-first notes editor.",
            },
          },
        ],
        finishReason: "tool_calls",
      },
    ];

    await orquestrator.messagingService.receiveWebMessage(webAddress, {
      text: "Save my idea for a Markdown notes editor",
    });
    await new Promise((resolve) => setTimeout(resolve, delay));

    const chat = await orquestrator.messagingService.getChatByChannelAddress(
      webAddress,
      ChatChannel.Web,
    );
    const summaries = await orquestrator.noteService.listNotes(user.id);
    expect(summaries).toHaveLength(1);
    const note = await orquestrator.noteService.getNoteById(
      user.id,
      summaries[0]?.id ?? "",
    );
    expect(note.markdown).toContain("Markdown-first");
    expect(note.idSourceMessage).toBe(chat?.messages[0]?.id);
    const turnId = chat?.messages[0]?.turnId ?? "";
    expect(chat?.getToolResult(turnId, "call-note")?.content).toMatchObject({
      type: MessageContentType.ToolResult,
      outcome: { status: ToolResultStatus.Succeeded },
    });
  });

  test("listenToMessage falls back to an empty text payload for unknown shapes", async () => {
    await orquestrator.clearDatabase();
    const phoneNumber = TestWhatsAppMessagingGateway.phoneNumber;
    await orquestrator.addAllowedNumber(phoneNumber);

    await orquestrator.messagingService.listenToMessage({
      fromAddress: phoneNumber,
      channelMessageId: uuidv4(),
      channel: ChatChannel.WhatsApp,
    } as never);
    await new Promise((r) => setTimeout(r, delay));

    const chat =
      await orquestrator.messagingService.getChatByPhoneNumber(phoneNumber);
    expect(chat?.messages[0]?.text).toBe("");
  });

  test("sendSignedInMessage persists signed-in copy for an existing chat", async () => {
    await orquestrator.clearDatabase();
    const phoneNumber = TestWhatsAppMessagingGateway.phoneNumber;
    await orquestrator.addAllowedNumber(phoneNumber);
    await orquestrator.createUser({ phoneNumber });
    await orquestrator.messagingService.listenToMessage({
      fromAddress: phoneNumber,
      channelMessageId: uuidv4(),
      channel: ChatChannel.WhatsApp,
      text: "seed",
    } as never);

    await orquestrator.deliveryService.sendSignedInMessage(phoneNumber);

    const savedChat =
      await orquestrator.messagingService.getChatByPhoneNumber(phoneNumber);
    expect(savedChat?.messages[0]?.text).toBe("seed");
    expect(savedChat?.messages.at(-1)?.text).toContain(
      "Conectado com o Google",
    );
  });

  test("dual-ID webhook keeps phone-valued whatsapp_address", async () => {
    await orquestrator.clearDatabase();
    const phoneNumber = TestWhatsAppMessagingGateway.phoneNumber;
    const bsuid = TestWhatsAppMessagingGateway.bsuid;
    await orquestrator.addAllowedNumber(phoneNumber);
    await orquestrator.createUser({ phoneNumber });

    await orquestrator.messagingService.receiveWhatsAppMessage(
      createReceiveMessage("legacy phone chat"),
      "sig",
    );
    await orquestrator.messagingService.receiveWhatsAppMessage(
      JSON.stringify({ dualIdWebhook: true }),
      "sig",
    );
    await new Promise((r) => setTimeout(r, delay));

    const chat = await orquestrator.messagingService.getChatByChannelAddress(
      phoneNumber,
      ChatChannel.WhatsApp,
    );
    expect(chat?.whatsAppAddress).toBe(phoneNumber);
    expect(
      await orquestrator.messagingService.getChatByChannelAddress(
        bsuid,
        ChatChannel.WhatsApp,
      ),
    ).toBeUndefined();

    const allowed = await orquestrator.database.sql<
      { channel_address: string }[]
    >`
      SELECT channel_address FROM allowed_entries
      WHERE channel = ${ChatChannel.WhatsApp}
      AND channel_address = ${phoneNumber}
    `;
    expect(allowed.length).toBe(1);

    const user =
      await orquestrator.authService.getUserByPhoneNumber(phoneNumber);
    expect(user?.bsuid).toBeUndefined();
  });

  test("deleteUserByChatChannelAddress deletes a dual-ID phone chat", async () => {
    await orquestrator.clearDatabase();
    const phoneNumber = TestWhatsAppMessagingGateway.phoneNumber;
    await orquestrator.addAllowedNumber(phoneNumber);
    await orquestrator.createUser({ phoneNumber });

    await orquestrator.messagingService.receiveWhatsAppMessage(
      createReceiveMessage("legacy phone chat"),
      "sig",
    );
    await orquestrator.messagingService.receiveWhatsAppMessage(
      JSON.stringify({ dualIdWebhook: true }),
      "sig",
    );
    await new Promise((r) => setTimeout(r, delay));

    expect(
      await orquestrator.messagingService.getChatByChannelAddress(
        phoneNumber,
        ChatChannel.WhatsApp,
      ),
    ).toBeDefined();

    await orquestrator.deleteUser(phoneNumber);

    expect(
      await orquestrator.authService.getUserByPhoneNumber(phoneNumber),
    ).toBeUndefined();
    expect(
      await orquestrator.messagingService.getChatByChannelAddress(
        phoneNumber,
        ChatChannel.WhatsApp,
      ),
    ).toBeUndefined();
  });

  test("getChatByChannelAddress without channel finds web chat by email", async () => {
    await orquestrator.clearDatabase();
    const user = await orquestrator.createUser({
      phoneNumber: "5511912345678",
    });
    const webAddress = user.email ?? "";
    await orquestrator.addAllowedWebId(webAddress);
    await orquestrator.messagingService.receiveWebMessage(webAddress, {
      text: "web lookup",
    });
    await new Promise((r) => setTimeout(r, delay));

    const chat =
      await orquestrator.messagingService.getChatByChannelAddress(webAddress);
    expect(chat?.channel).toBe(ChatChannel.Web);
    expect(chat?.webAddress).toBe(webAddress);
  });

  test("deleteUserByChatChannelAddress deletes a web chat by email", async () => {
    await orquestrator.clearDatabase();
    const user = await orquestrator.createUser({
      phoneNumber: "5511912345678",
    });
    const webAddress = user.email ?? "";
    await orquestrator.addAllowedWebId(webAddress);
    await orquestrator.messagingService.receiveWebMessage(webAddress, {
      text: "delete me",
    });
    await new Promise((r) => setTimeout(r, delay));

    await orquestrator.deleteUser(webAddress);

    expect(
      await orquestrator.authService.getUserByEmail(webAddress),
    ).toBeUndefined();
    expect(
      await orquestrator.messagingService.getChatByChannelAddress(webAddress),
    ).toBeUndefined();
  });

  test("isAllowedChannelAddress accepts BSUID-valued allowlist rows", async () => {
    await orquestrator.clearDatabase();
    const bsuid = TestWhatsAppMessagingGateway.bsuid;
    await orquestrator.addAllowedWhatsAppId(bsuid);

    await orquestrator.messagingService.receiveWhatsAppMessage(
      JSON.stringify({ bsuidOnlyWebhook: true }),
      "sig",
    );
    await new Promise((r) => setTimeout(r, delay));

    const chat = await orquestrator.messagingService.getChatByChannelAddress(
      bsuid,
      ChatChannel.WhatsApp,
    );
    expect(chat?.whatsAppAddress).toBe(bsuid);
  });

  test("BSUID provider APIs find chats without phone normalization", async () => {
    await orquestrator.clearDatabase();
    const bsuid = TestWhatsAppMessagingGateway.bsuid;
    await orquestrator.addAllowedWhatsAppId(bsuid);
    await orquestrator.createUser({ bsuid });

    await orquestrator.messagingService.receiveWhatsAppMessage(
      JSON.stringify({ bsuidOnlyWebhook: true }),
      "sig",
    );
    await new Promise((r) => setTimeout(r, delay));

    const transcripts = await orquestrator.getTranscripts(bsuid);
    expect(transcripts).toHaveLength(0);

    await orquestrator.accountsService.deleteChat(bsuid);
    const chat = await orquestrator.messagingService.getChatByChannelAddress(
      bsuid,
      ChatChannel.WhatsApp,
    );
    expect(chat).toBeUndefined();
  });
});
