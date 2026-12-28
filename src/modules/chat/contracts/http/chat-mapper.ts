import type { AiModelConfigurationDTO } from "~/modules/chat/domain/ai-chat";
import type { AiGeneration } from "~/modules/chat/domain/ai-generation";
import type { ChatPageDTO } from "~/modules/chat/domain/chat-page";
import type { Message } from "~/modules/chat/domain/message";
import { MessageAudience } from "~/modules/chat/domain/message-audience";
import { MessageContentType } from "~/modules/chat/domain/message-content-type";
import { MessageRole } from "~/modules/chat/domain/message-role";
import { ReasoningEffort } from "~/modules/chat/domain/reasoning-effort";
import type {
  AiGenerationTraceDTO,
  ChannelMessageResponseDTO,
  ChatMessagesResponseDTO,
} from "./chat";

export function toChannelMessageResponse(
  message: Message,
  trace?: AiGenerationTraceDTO[],
  isAnswered?: boolean,
): ChannelMessageResponseDTO {
  return {
    ...message.toJSON(),
    sequence: message.sequence,
    clientMessageId: message.channelMessageId,
    trace,
    isAnswered,
  };
}

export function toChatMessagesResponse(
  page: ChatPageDTO | undefined,
  modelConfiguration: AiModelConfigurationDTO,
): ChatMessagesResponseDTO {
  if (!page) {
    return {
      ...modelConfiguration,
      messages: [],
      reasoningEffort: ReasoningEffort.Off,
    };
  }
  const { chat, olderCursor } = page;
  const channelMessages = chat.getChannelMessages();
  const traceAnchorByTurn = new Map<string, string>();
  const answeredTurnIds = new Set<string>();
  const messagesByGenerationId = Map.groupBy(
    chat.messages,
    (message) => message.generationId,
  );
  const generationsByTurnId = Map.groupBy(
    chat.generations,
    (generation) => generation.turnId,
  );
  for (const message of channelMessages) {
    if (message.role !== MessageRole.Assistant) continue;
    answeredTurnIds.add(message.turnId);
    if (generationsByTurnId.has(message.turnId)) {
      traceAnchorByTurn.set(message.turnId, message.id);
    }
  }
  return {
    ...modelConfiguration,
    messages: channelMessages.map((message) => {
      let trace: AiGenerationTraceDTO[] | undefined;
      if (traceAnchorByTurn.get(message.turnId) === message.id) {
        trace = createTurnTrace(
          generationsByTurnId.get(message.turnId) ?? [],
          messagesByGenerationId,
        );
        if (trace.length === 0) trace = undefined;
      }
      let isAnswered: boolean | undefined;
      if (message.role === MessageRole.User) {
        isAnswered = answeredTurnIds.has(message.turnId);
      }
      return toChannelMessageResponse(message, trace, isAnswered);
    }),
    olderCursor,
    chatId: chat.id,
    reasoningEffort: chat.reasoningEffort,
  };
}

function createTurnTrace(
  generations: AiGeneration[],
  messagesByGenerationId: Map<string | undefined, Message[]>,
): AiGenerationTraceDTO[] {
  const trace: AiGenerationTraceDTO[] = [];
  for (const generation of generations) {
    const items: AiGenerationTraceDTO["items"] = [];
    for (const message of messagesByGenerationId.get(generation.id) ?? []) {
      const content = message.content;
      if (content.type === MessageContentType.Reasoning) {
        items.push({
          type: "reasoning",
          text: content.text,
          redacted: content.redacted,
        });
      } else if (content.type === MessageContentType.ToolCall) {
        items.push({
          type: "toolCall",
          callId: content.callId,
          name: content.name,
          arguments: content.arguments,
        });
      } else if (content.type === MessageContentType.ToolResult) {
        items.push({
          type: "toolResult",
          callId: content.callId,
          outcome: content.outcome,
        });
      } else if (
        content.type === MessageContentType.Text &&
        message.audience === MessageAudience.Model
      ) {
        items.push({ type: "text", text: content.text });
      }
    }
    if (
      items.length === 0 &&
      !generation.provider &&
      !generation.model &&
      !generation.usage
    ) {
      continue;
    }
    trace.push({
      id: generation.id,
      provider: generation.provider,
      model: generation.model,
      api: generation.api,
      reasoningEffort: generation.reasoningEffort,
      finishReason: generation.finishReason,
      usage: generation.usage,
      items,
    });
  }
  return trace;
}
