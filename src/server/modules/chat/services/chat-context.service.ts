import {
  type AiContextCompactionPolicy,
  createAiContextCompactionPolicy,
  selectCompactableTurns,
} from "~/domain/chat/ai-context-compaction-policy";
import type { Chat } from "~/domain/chat/chat";
import { ConversationSummary } from "~/domain/chat/conversation-summary";
import type { Message, MessageContent } from "~/domain/chat/message";
import { MessageContentType } from "~/domain/chat/message-content-type";
import { ToolResultStatus } from "~/domain/chat/tool-result-status";
import { ValidationException } from "~/domain/shared/domain-errors";
import type {
  AiChatContextMessageDTO,
  AiChatGateway,
  AiModelSelectionDTO,
  AiToolDefinitionDTO,
} from "~/server/modules/chat/gateways/ai-chat";
import type { ChatRepository } from "~/server/modules/chat/repositories/chat.repository";
import { UnauthorizedException } from "~/server/shared/errors/application-errors";
import { toExceptionAttributes } from "~/server/shared/errors/exception-attributes";
import {
  type LoggerGateway,
  LogSeverity,
} from "~/server/shared/gateways/logger";

const fillableInputRatio = 0.75;
const charactersPerToken = 3;

export class ChatContextService {
  constructor(
    private chats: ChatRepository,
    private aiChatGateway: AiChatGateway,
    private logger: LoggerGateway,
  ) {}

  async build(
    chat: Chat,
    channelAddress: string,
    tools: AiToolDefinitionDTO[],
    reasoningTurnId: string,
    model: AiModelSelectionDTO,
    signal?: AbortSignal,
  ): Promise<AiChatContextMessageDTO[]> {
    if (!chat.idUser) {
      throw new UnauthorizedException("Authenticated user is required");
    }
    const idUser = chat.idUser;
    const policy = createAiContextCompactionPolicy(
      this.aiChatGateway.getContextWindowTokens(model),
      this.aiChatGateway.getMaxOutputTokens(model),
    );
    const estimate = (candidates: AiChatContextMessageDTO[]) =>
      this.estimateModelContext(
        idUser,
        model,
        channelAddress,
        candidates,
        tools,
        chat.summary,
      );
    const currentRounds = getLongestToolResults(chat, reasoningTurnId);
    let messages = this.toAiContextMessages(
      chat,
      chat.getModelMessages(reasoningTurnId),
      policy,
    );
    let requestTokens = estimate(messages);
    while (true) {
      const compactableTurns = selectCompactableTurns(
        chat.getUncompactedTurns(),
        policy.protectedRecentTurns,
      );
      if (compactableTurns.length === 0) break;
      const shouldMakeRoom = this.canCompactionFitCurrentTurn(
        chat,
        compactableTurns,
        reasoningTurnId,
        currentRounds,
        policy,
        estimate,
      );
      if (!shouldMakeRoom && requestTokens <= policy.triggerTokens) break;
      try {
        let requiredTurns = compactableTurns;
        if (!shouldMakeRoom) {
          requiredTurns = this.selectTurnsForCompaction(
            chat,
            compactableTurns,
            reasoningTurnId,
            idUser,
            model,
            channelAddress,
            tools,
            policy,
          );
        }
        const turns = this.limitSummaryBatch(
          chat,
          requiredTurns,
          idUser,
          model,
          channelAddress,
          policy,
        );
        await this.compactChat(chat, turns, model, policy, signal);
      } catch (error) {
        if (requestTokens > policy.hardInputTokens) throw error;
        this.logger.emit({
          name: "chat.compaction.failed",
          severity: LogSeverity.Warn,
          message:
            "Chat compaction failed and the history was sent without a new summary",
          attributes: toExceptionAttributes(error),
        });
        break;
      }
      messages = this.toAiContextMessages(
        chat,
        chat.getModelMessages(reasoningTurnId),
        policy,
      );
      requestTokens = estimate(messages);
    }
    if (requestTokens > policy.hardInputTokens) {
      throw new ValidationException(
        "The protected recent turns exceed the model context budget",
        "Choose a model with a larger context window.",
      );
    }
    return this.expandCurrentToolResults(
      chat,
      messages,
      reasoningTurnId,
      currentRounds,
      policy,
      estimate,
    );
  }

  async compactAll(
    chat: Chat,
    idUser: string,
    channelAddress: string,
    model: AiModelSelectionDTO,
  ): Promise<boolean> {
    const policy = createAiContextCompactionPolicy(
      this.aiChatGateway.getContextWindowTokens(model),
      this.aiChatGateway.getMaxOutputTokens(model),
    );
    let isCompacted = false;
    while (true) {
      const compactableTurns = selectCompactableTurns(
        chat.getUncompactedTurns(),
        policy.protectedRecentTurns,
      );
      if (compactableTurns.length === 0) break;
      const turns = this.limitSummaryBatch(
        chat,
        compactableTurns,
        idUser,
        model,
        channelAddress,
        policy,
      );
      await this.compactChat(chat, turns, model, policy);
      isCompacted = true;
    }
    return isCompacted;
  }

  private canCompactionFitCurrentTurn(
    chat: Chat,
    compactableTurns: Message[][],
    reasoningTurnId: string,
    currentRounds: Map<string, number>,
    policy: AiContextCompactionPolicy,
    estimate: (messages: AiChatContextMessageDTO[]) => number,
  ): boolean {
    const pastCharacters = policy.pastToolResultTokens * charactersPerToken;
    if (Math.max(0, ...currentRounds.values()) <= pastCharacters) return false;
    const canFit = (messages: Message[]) =>
      estimate(
        this.toAiContextMessages(chat, messages, policy, currentRounds),
      ) <=
      policy.hardInputTokens * fillableInputRatio;
    const modelMessages = chat.getModelMessages(reasoningTurnId);
    if (canFit(modelMessages)) return false;
    const compactableIds = new Set(
      compactableTurns.flat().map((message) => message.id),
    );
    return canFit(
      modelMessages.filter((message) => !compactableIds.has(message.id)),
    );
  }

  private expandCurrentToolResults(
    chat: Chat,
    limitedMessages: AiChatContextMessageDTO[],
    reasoningTurnId: string,
    currentRounds: Map<string, number>,
    policy: AiContextCompactionPolicy,
    estimate: (messages: AiChatContextMessageDTO[]) => number,
  ): AiChatContextMessageDTO[] {
    const modelMessages = chat.getModelMessages(reasoningTurnId);
    const step = policy.pastToolResultTokens * charactersPerToken;
    const largeRounds = [...currentRounds].filter(
      ([, longest]) => longest > step,
    );
    if (largeRounds.length > 1) {
      const whole = this.toAiContextMessages(
        chat,
        modelMessages,
        policy,
        currentRounds,
      );
      if (estimate(whole) <= policy.hardInputTokens * fillableInputRatio) {
        return whole;
      }
    }
    const limits = new Map<string, number>();
    let expanded = limitedMessages;
    for (const [generationId, longest] of largeRounds.reverse()) {
      let fitting = step;
      let candidate = longest;
      let exceeding = longest;
      while (candidate > fitting) {
        limits.set(generationId, candidate);
        const messages = this.toAiContextMessages(
          chat,
          modelMessages,
          policy,
          limits,
        );
        if (estimate(messages) <= policy.hardInputTokens * fillableInputRatio) {
          expanded = messages;
          fitting = candidate;
        } else {
          exceeding = candidate;
        }
        if (exceeding - fitting <= step) break;
        candidate = Math.floor((fitting + exceeding) / 2);
      }
      if (fitting < longest) break;
    }
    return expanded;
  }

  private selectTurnsForCompaction(
    chat: Chat,
    compactableTurns: Message[][],
    reasoningTurnId: string,
    idUser: string,
    model: AiModelSelectionDTO,
    channelAddress: string,
    tools: AiToolDefinitionDTO[],
    policy: AiContextCompactionPolicy,
  ): Message[][] {
    const modelMessages = chat.getModelMessages(reasoningTurnId);
    let first = 0;
    let last = compactableTurns.length - 1;
    let selectedCount = compactableTurns.length;
    while (first <= last) {
      const middle = Math.floor((first + last) / 2);
      const turn = compactableTurns[middle];
      const cursor = turn?.[turn.length - 1]?.sequence;
      if (cursor === undefined) {
        throw new ValidationException(
          "Cannot compact messages without a persisted sequence",
        );
      }
      const remaining = this.toAiContextMessages(
        chat,
        modelMessages.filter(
          (message) =>
            message.sequence === undefined || message.sequence > cursor,
        ),
        policy,
      );
      const estimate = this.estimateModelContext(
        idUser,
        model,
        channelAddress,
        remaining,
        tools,
        chat.summary,
      );
      if (estimate <= policy.targetTokens) {
        selectedCount = middle + 1;
        last = middle - 1;
      } else {
        first = middle + 1;
      }
    }
    return compactableTurns.slice(0, selectedCount);
  }

  private limitSummaryBatch(
    chat: Chat,
    turns: Message[][],
    idUser: string,
    model: AiModelSelectionDTO,
    channelAddress: string,
    policy: AiContextCompactionPolicy,
  ): Message[][] {
    const summaryInputTokens = Math.floor(
      policy.hardInputTokens * fillableInputRatio,
    );
    let first = 0;
    let last = turns.length - 1;
    let selectedCount = 0;
    while (first <= last) {
      const middle = Math.floor((first + last) / 2);
      const messages = this.toAiContextMessages(
        chat,
        turns.slice(0, middle + 1).flat(),
        policy,
      );
      const estimate = this.estimateModelContext(
        idUser,
        model,
        channelAddress,
        messages,
        [],
        chat.summary,
      );
      if (estimate <= summaryInputTokens) {
        selectedCount = middle + 1;
        first = middle + 1;
      } else {
        last = middle - 1;
      }
    }
    if (selectedCount === 0) {
      throw new ValidationException(
        "A completed turn is too large to compact safely",
        "Choose a model with a larger context window.",
      );
    }
    return turns.slice(0, selectedCount);
  }

  private estimateModelContext(
    idUser: string,
    model: AiModelSelectionDTO,
    channelAddress: string,
    messages: AiChatContextMessageDTO[],
    tools: AiToolDefinitionDTO[],
    memory?: ConversationSummary,
  ): number {
    return this.aiChatGateway.estimateInputTokens({
      idUser,
      model,
      channelAddress,
      messages,
      tools,
      memory,
    });
  }

  private async compactChat(
    chat: Chat,
    turns: Message[][],
    model: AiModelSelectionDTO,
    policy: AiContextCompactionPolicy,
    signal?: AbortSignal,
  ): Promise<void> {
    if (!chat.idUser) {
      throw new UnauthorizedException("Authenticated user is required");
    }
    const idUser = chat.idUser;
    const messages = turns.flat();
    const lastMessage = messages[messages.length - 1];
    if (lastMessage?.sequence === undefined) {
      throw new ValidationException(
        "Cannot compact messages without a persisted sequence",
      );
    }
    const previousSummary = chat.summary;
    const previousUpdatedAt = chat.updatedAt;
    const candidate = await this.aiChatGateway.generateSummary(
      idUser,
      model,
      this.toAiContextMessages(chat, messages, policy),
      previousSummary,
      signal,
    );
    chat.setSummary(
      new ConversationSummary({
        userProfile: candidate.userProfile,
        durableFacts: candidate.durableFacts,
        compactedThroughSequence: lastMessage.sequence,
      }),
    );
    try {
      await this.chats.saveSummary(chat, previousSummary);
    } catch (ex) {
      chat.summary = previousSummary;
      chat.updatedAt = previousUpdatedAt;
      throw ex;
    }
  }

  private toAiContextMessages(
    chat: Chat,
    messages: Message[],
    policy: AiContextCompactionPolicy,
    limits?: Map<string, number>,
  ): AiChatContextMessageDTO[] {
    const pastCharacters = policy.pastToolResultTokens * charactersPerToken;
    const generationsById = new Map(
      chat.generations.map((generation) => [generation.id, generation]),
    );
    return messages.map((message) => {
      let maximumCharacters = pastCharacters;
      if (message.generationId) {
        maximumCharacters = limits?.get(message.generationId) ?? pastCharacters;
      }
      const contextMessage: AiChatContextMessageDTO = {
        role: message.role,
        content: limitToolResult(message.content, maximumCharacters),
        timestamp: message.createdAt.getTime(),
      };
      if (!message.generationId) return contextMessage;
      const generation = generationsById.get(message.generationId);
      if (!generation) {
        throw new ValidationException(
          "A message references an AI generation that does not exist",
        );
      }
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
    });
  }
}

function getLongestToolResults(
  chat: Chat,
  turnId: string,
): Map<string, number> {
  const longest = new Map<string, number>();
  for (const message of chat.getModelMessages(turnId)) {
    if (message.turnId !== turnId || !message.generationId) continue;
    const length = serializeToolData(message.content)?.length;
    if (length === undefined) continue;
    longest.set(
      message.generationId,
      Math.max(length, longest.get(message.generationId) ?? 0),
    );
  }
  return longest;
}

function serializeToolData(content: MessageContent): string | undefined {
  if (
    content.type !== MessageContentType.ToolResult ||
    content.outcome.status !== ToolResultStatus.Succeeded
  ) {
    return undefined;
  }
  return JSON.stringify(content.outcome.data);
}

function limitToolResult(
  content: MessageContent,
  maximumCharacters: number,
): MessageContent {
  const json = serializeToolData(content);
  if (
    json === undefined ||
    json.length <= maximumCharacters ||
    content.type !== MessageContentType.ToolResult
  ) {
    return content;
  }
  const half = Math.floor(maximumCharacters / 2);
  const data = {
    incomplete: `This result was cut to save space: only the first and last ${half} of its ${json.length} characters are below, and the middle is missing. Do not count, sum or list from it as if it were complete. When the rest is needed, read it again with a read tool, with a smaller limit or a narrower filter if the tool has one. Never repeat a call that creates or changes something.`,
    start: json.slice(0, half),
    end: json.slice(-half),
  };
  if (JSON.stringify(data).length >= json.length) return content;
  return {
    ...content,
    outcome: { status: ToolResultStatus.Succeeded, data },
  };
}
