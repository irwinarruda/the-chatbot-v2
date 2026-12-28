import type {
  Api,
  AssistantMessage,
  JsonObject,
  Model,
  Message as PiMessage,
  StopReason,
  TextContent,
  Usage,
} from "@earendil-works/pi-ai";
import { z } from "zod";
import { replyWithOptions } from "~/modules/chat/contracts/tools/reply-with-options";
import type {
  AiChatContextMessageDTO,
  AiGenerationContextDTO,
} from "~/modules/chat/domain/ai-chat";
import { MessageContentType } from "~/modules/chat/domain/message-content-type";
import { MessageRole } from "~/modules/chat/domain/message-role";
import { ToolResultStatus } from "~/modules/chat/domain/tool-result-status";
import { assertValid } from "~/shared/domain/domain-errors";

const emptyUsage: Usage = {
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
  totalTokens: 0,
  cost: {
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
    total: 0,
  },
};

export function mapPiMessages(
  messages: AiChatContextMessageDTO[],
  model: Model<Api>,
): PiMessage[] {
  const mapped: PiMessage[] = [];
  const toolNames = new Map<string, string>();
  let currentGenerationId: string | undefined;
  let optionsReplyCount = 0;
  for (const message of messages) {
    const content = message.content;
    if (content.type === MessageContentType.ToolResult) {
      const toolName = toolNames.get(content.callId);
      assertValid(
        toolName,
        "Tool results must follow their tool call in the model context",
      );
      const outcomeText = JSON.stringify(content.outcome);
      mapped.push({
        role: "toolResult",
        toolCallId: content.callId,
        toolName,
        content: [{ type: "text", text: outcomeText }],
        details: z.json().parse(JSON.parse(outcomeText)),
        isError: content.outcome.status !== ToolResultStatus.Succeeded,
        timestamp: message.timestamp,
      });
      currentGenerationId = undefined;
      continue;
    }
    if (message.role === MessageRole.Assistant) {
      assertValid(
        content.type !== MessageContentType.Audio &&
          content.type !== MessageContentType.Command,
        "Assistant model messages cannot carry audio or command content",
      );
      const generationId = message.generation?.id;
      let options: string[] = [];
      if (content.type === MessageContentType.Button) {
        options = content.options ?? [];
      }
      let assistant = mapped[mapped.length - 1];
      if (
        assistant?.role !== "assistant" ||
        currentGenerationId !== generationId
      ) {
        assistant = createAssistantMessage(
          message.generation,
          model,
          message.timestamp,
          content.type === MessageContentType.ToolCall || options.length > 0,
        );
        mapped.push(assistant);
      }
      currentGenerationId = generationId;
      if (content.type === MessageContentType.Reasoning) {
        assistant.content.push({
          type: "thinking",
          thinking: content.text,
          thinkingSignature: content.thinkingSignature,
          redacted: content.redacted,
        });
        continue;
      }
      if (content.type === MessageContentType.ToolCall) {
        toolNames.set(content.callId, content.name);
        let toolArguments: JsonObject;
        if (content.arguments && typeof content.arguments === "object") {
          toolArguments = z
            .record(z.string(), z.json())
            .parse(JSON.parse(JSON.stringify(content.arguments)));
        } else {
          toolArguments = { raw: String(content.arguments ?? "") };
        }
        assistant.content.push({
          type: "toolCall",
          id: content.callId,
          name: content.name,
          arguments: toolArguments,
          thoughtSignature: content.thoughtSignature,
        });
        continue;
      }
      if (options.length > 0) {
        optionsReplyCount += 1;
        const callId = `reply_${optionsReplyCount}`;
        const outcome = {
          status: ToolResultStatus.Succeeded,
          data: { message: "Options sent" },
        };
        assistant.content.push({
          type: "toolCall",
          id: callId,
          name: replyWithOptions.name,
          arguments: { message: content.text, options },
        });
        mapped.push({
          role: "toolResult",
          toolCallId: callId,
          toolName: replyWithOptions.name,
          content: [{ type: "text", text: JSON.stringify(outcome) }],
          details: outcome,
          isError: false,
          timestamp: message.timestamp,
        });
        currentGenerationId = undefined;
        continue;
      }
      const textContent: TextContent = {
        type: "text",
        text: content.text,
      };
      if (content.type === MessageContentType.Text) {
        textContent.textSignature = content.textSignature;
      }
      assistant.content.push(textContent);
      continue;
    }
    currentGenerationId = undefined;
    assertValid(
      message.role === MessageRole.User,
      "Unsupported message role in AI context",
    );
    let text: string | undefined;
    if (content.type === MessageContentType.Audio) {
      text = content.transcript;
    } else if (
      content.type === MessageContentType.Text ||
      content.type === MessageContentType.Button
    ) {
      text = content.text;
    }
    assertValid(
      text !== undefined,
      "User messages cannot carry model-only content to the provider",
    );
    mapped.push({
      role: "user",
      content: text,
      timestamp: message.timestamp,
    });
  }
  return mapped;
}

function createAssistantMessage(
  generation: AiGenerationContextDTO | undefined,
  model: Model<Api>,
  timestamp: number,
  hasToolCall: boolean,
): AssistantMessage {
  let stopReason: StopReason = "stop";
  if (hasToolCall) stopReason = "toolUse";
  if (generation && isStopReason(generation.finishReason)) {
    stopReason = generation.finishReason;
  }
  return {
    role: "assistant",
    content: [],
    api: (generation?.api ?? model.api) as AssistantMessage["api"],
    provider: (generation?.provider ??
      model.provider) as AssistantMessage["provider"],
    model: generation?.model ?? model.id,
    responseModel: generation?.responseModel,
    responseId: generation?.responseId,
    diagnostics: generation?.diagnostics as AssistantMessage["diagnostics"],
    usage: generation?.usage ?? structuredClone(emptyUsage),
    stopReason,
    timestamp: generation?.timestamp ?? timestamp,
  };
}

function isStopReason(value: string): value is StopReason {
  return ["stop", "length", "toolUse", "error", "aborted"].includes(value);
}
