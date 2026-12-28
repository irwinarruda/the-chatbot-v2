import type { ChatResponseProgressEventDTO } from "~/modules/chat/contracts/http/chat";
import type {
  AiCompletionProgressDTO,
  AiCompletionResponseDTO,
  AiModelSelectionDTO,
  AiToolDefinitionDTO,
  AssistantGenerationContentDTO,
} from "~/modules/chat/domain/ai-chat";
import type { Chat } from "~/modules/chat/domain/chat";
import type { Message, ToolCallContent } from "~/modules/chat/domain/message";
import { MessageAudience } from "~/modules/chat/domain/message-audience";
import { MessageContentType } from "~/modules/chat/domain/message-content-type";
import type { SendMessageRecipientDTO } from "~/modules/chat/domain/messaging";
import { ToolResultStatus } from "~/modules/chat/domain/tool-result-status";
import type { AiChatGateway } from "~/modules/chat/server/gateways/ai-chat";
import type { ChatRepository } from "~/modules/chat/server/repositories/chat.repository";
import type { AiModelService } from "~/modules/chat/server/services/ai-model.service";
import type { ChatContextService } from "~/modules/chat/server/services/chat-context.service";
import type { ChatDeliveryService } from "~/modules/chat/server/services/chat-delivery.service";
import type { ToolExecutor } from "~/modules/chat/server/services/tool-executor.service";
import {
  MessageLoader,
  MessageTemplate,
} from "~/modules/chat/server/utils/message-loader";
import type { DatabaseGateway } from "~/server/shared/database/database";
import { UnauthorizedException } from "~/server/shared/errors/application-errors";
import {
  assertValid,
  ValidationException,
} from "~/shared/domain/domain-errors";

export type ChatResponseProgressListener = (
  event: ChatResponseProgressEventDTO,
) => void;

interface AgentTurn {
  chat: Chat;
  idUser: string;
  sourceMessage: Message;
  recipient: SendMessageRecipientDTO;
  model: AiModelSelectionDTO;
  tools: AiToolDefinitionDTO[];
  signal: AbortSignal;
  onProgress?: ChatResponseProgressListener;
}

const maximumToolRounds = 8;
const turnTimeoutMs = 220_000;

export class AiAgentService {
  constructor(
    private readonly database: DatabaseGateway,
    private readonly chats: ChatRepository,
    private readonly delivery: ChatDeliveryService,
    private readonly context: ChatContextService,
    private readonly aiModels: AiModelService,
    private readonly aiChat: AiChatGateway,
    private readonly tools: ToolExecutor,
  ) {}

  hasPossibleWrite(chat: Chat, turnId: string): boolean {
    return chat.messages.some((message) => {
      const { content } = message;
      if (
        message.turnId !== turnId ||
        content.type !== MessageContentType.ToolCall ||
        !this.tools.isMutating(content.name)
      ) {
        return false;
      }
      const result = chat.getToolResult(turnId, content.callId)?.content;
      return (
        result?.type !== MessageContentType.ToolResult ||
        result.outcome.status !== ToolResultStatus.Failed
      );
    });
  }

  async run(
    chat: Chat,
    sourceMessage: Message,
    recipient: SendMessageRecipientDTO,
    onProgress?: ChatResponseProgressListener,
  ): Promise<void> {
    const { idUser } = chat;
    if (!idUser) {
      throw new UnauthorizedException("Authenticated user is required");
    }
    const signal = AbortSignal.timeout(turnTimeoutMs);
    const model = await this.aiModels.getForUser(idUser);
    await this.closeUnconfirmedCalls(chat);
    const turn: AgentTurn = {
      chat,
      idUser,
      sourceMessage,
      recipient,
      model,
      tools: this.tools.getDefinitions(),
      signal,
      onProgress,
    };
    for (let round = 1; round <= maximumToolRounds; round++) {
      const response = await this.complete(turn, round);
      const toolCalls = response.items.filter(
        (item) => item.type === MessageContentType.ToolCall,
      );
      const messages = await this.record(turn, response, toolCalls);
      if (toolCalls.length === 0) {
        await this.deliver(recipient, messages);
        return;
      }
      await this.runTools(turn, toolCalls, round);
    }
    await this.delivery.sendTextMessage(
      recipient,
      MessageLoader.getMessage(MessageTemplate.ToolRoundsExceeded),
      chat,
      { turnId: sourceMessage.turnId },
    );
  }

  private async closeUnconfirmedCalls(chat: Chat): Promise<void> {
    for (const message of chat.messages) {
      if (
        message.content.type !== MessageContentType.ToolCall ||
        chat.getToolResult(message.turnId, message.content.callId)
      ) {
        continue;
      }
      const result = chat.addToolResult(message.turnId, {
        type: MessageContentType.ToolResult,
        callId: message.content.callId,
        outcome: {
          status: ToolResultStatus.Unknown,
          code: "UnconfirmedOutcome",
          message:
            "The previous operation may have completed, but its outcome could not be confirmed.",
        },
      });
      await this.chats.createMessage(result);
    }
  }

  private async complete(
    turn: AgentTurn,
    round: number,
  ): Promise<AiCompletionResponseDTO> {
    const { chat, idUser, model, tools, signal } = turn;
    const channelAddress = turn.recipient.toAddress;
    const messages = await this.context.build(
      chat,
      channelAddress,
      tools,
      turn.sourceMessage.turnId,
      model,
      signal,
    );
    return this.aiChat.complete(
      {
        idUser,
        model,
        channelAddress,
        messages,
        tools,
        reasoningEffort: chat.reasoningEffort,
        memory: chat.summary,
      },
      (progress) => turn.onProgress?.(toProgressEvent(progress, round)),
      signal,
    );
  }

  private async record(
    turn: AgentTurn,
    response: AiCompletionResponseDTO,
    toolCalls: ToolCallContent[],
  ): Promise<Message[]> {
    const { chat } = turn;
    const { turnId } = turn.sourceMessage;
    assertCallIdsNotReused(chat, turnId, toolCalls);
    const generation = chat.addGeneration({
      turnId,
      provider: response.provider,
      model: response.model,
      api: response.api,
      responseModel: response.responseModel,
      responseId: response.responseId,
      reasoningEffort: chat.reasoningEffort,
      finishReason: response.finishReason,
      usage: response.usage,
      diagnostics: response.diagnostics,
    });
    const previousMessageCount = chat.messages.length;
    let audience: MessageAudience = MessageAudience.Both;
    if (toolCalls.length > 0) audience = MessageAudience.Model;
    const messages: Message[] = [];
    for (const item of response.items) {
      const message = addGeneratedMessage(chat, item, {
        turnId,
        audience,
        generationId: generation.id,
      });
      if (message) messages.push(message);
    }
    try {
      await this.database.transaction(async (sql) => {
        await this.chats.createGeneration(generation, sql);
        for (const message of messages) {
          await this.chats.createMessage(message, sql);
        }
      });
    } catch (error) {
      chat.generations.pop();
      chat.messages.splice(previousMessageCount);
      throw error;
    }
    return messages;
  }

  private async deliver(
    recipient: SendMessageRecipientDTO,
    messages: Message[],
  ): Promise<void> {
    const channelMessages = messages.filter(
      (message) => message.isChannelVisible,
    );
    assertValid(
      channelMessages.length > 0,
      "The AI returned no channel-visible response",
    );
    await this.delivery.deliverGenerated(recipient, channelMessages);
  }

  private async runTools(
    turn: AgentTurn,
    toolCalls: ToolCallContent[],
    round: number,
  ): Promise<void> {
    const { chat, sourceMessage } = turn;
    const pendingCalls = toolCalls.filter(
      (call) =>
        chat.getToolResult(sourceMessage.turnId, call.callId)?.content.type !==
        MessageContentType.ToolResult,
    );
    const results = await this.tools.executeRound(pendingCalls, {
      idUser: turn.idUser,
      idSourceMessage: sourceMessage.id,
      channelAddress: chat.getChannelAddress(),
      model: turn.model,
    });
    for (const [index, result] of results.entries()) {
      const resultMessage = chat.addToolResult(sourceMessage.turnId, result);
      await this.chats.createMessage(resultMessage);
      turn.onProgress?.({
        type: "toolResult",
        round,
        callId: result.callId,
        name: pendingCalls[index].name,
        outcome: result.outcome,
      });
    }
  }
}

function toProgressEvent(
  progress: AiCompletionProgressDTO,
  round: number,
): ChatResponseProgressEventDTO {
  if (progress.type === "reasoningDelta") return { ...progress, round };
  return {
    type: "toolCall",
    round,
    contentIndex: progress.contentIndex,
    callId: progress.call.callId,
    name: progress.call.name,
    arguments: progress.call.arguments,
  };
}

function assertCallIdsNotReused(
  chat: Chat,
  turnId: string,
  toolCalls: ToolCallContent[],
): void {
  for (const call of toolCalls) {
    const existing = chat.getToolCall(turnId, call.callId);
    if (!existing) continue;
    if (
      existing.content.type !== MessageContentType.ToolCall ||
      existing.content.name !== call.name ||
      JSON.stringify(existing.content.arguments) !==
        JSON.stringify(call.arguments) ||
      existing.content.thoughtSignature !== call.thoughtSignature
    ) {
      throw new ValidationException(
        "A tool call ID was reused with different arguments",
      );
    }
  }
}

function addGeneratedMessage(
  chat: Chat,
  item: AssistantGenerationContentDTO,
  options: { turnId: string; audience: MessageAudience; generationId: string },
): Message | undefined {
  const { turnId, generationId } = options;
  if (item.type === MessageContentType.Reasoning) {
    return chat.addAssistantReasoningMessage(turnId, generationId, item.text, {
      thinkingSignature: item.thinkingSignature,
      redacted: item.redacted,
    });
  }
  if (item.type === MessageContentType.ToolCall) {
    if (chat.getToolCall(turnId, item.callId)) return undefined;
    return chat.addAssistantToolCall(turnId, generationId, item);
  }
  if (item.type === MessageContentType.Button) {
    return chat.addAssistantButtonMessage(
      item.text,
      item.options ?? [],
      options,
    );
  }
  return chat.addAssistantTextMessage(item.text, {
    ...options,
    textSignature: item.textSignature,
  });
}
