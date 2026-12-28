import { v4 as uuidv4 } from "uuid";
import {
  assertValid,
  ValidationException,
} from "~/shared/domain/domain-errors";
import { MessageAudience } from "./message-audience";
import { MessageContentType } from "./message-content-type";
import { MessageRole } from "./message-role";
import { MessageUserType } from "./message-user-type";
import { ToolResultStatus } from "./tool-result-status";

export type ToolResultOutcome =
  | { status: typeof ToolResultStatus.Succeeded; data: unknown }
  | { status: typeof ToolResultStatus.Failed; code: string; message: string }
  | { status: typeof ToolResultStatus.Unknown; code: string; message: string };

export type MessageContent =
  | {
      type: typeof MessageContentType.Text;
      text: string;
      textSignature?: string;
    }
  | {
      type: typeof MessageContentType.Button;
      text: string;
      options?: string[];
    }
  | {
      type: typeof MessageContentType.Audio;
      mediaId?: string;
      mediaUrl?: string;
      mimeType: string;
      transcript?: string;
    }
  | {
      type: typeof MessageContentType.Command;
      raw: string;
      name: string;
      arguments: Record<string, string>;
    }
  | {
      type: typeof MessageContentType.Reasoning;
      text: string;
      thinkingSignature?: string;
      redacted?: boolean;
    }
  | {
      type: typeof MessageContentType.ToolCall;
      callId: string;
      name: string;
      arguments: unknown;
      thoughtSignature?: string;
    }
  | {
      type: typeof MessageContentType.ToolResult;
      callId: string;
      outcome: ToolResultOutcome;
    };

export type ToolCallContent = Extract<
  MessageContent,
  { type: typeof MessageContentType.ToolCall }
>;
export type ToolResultContent = Extract<
  MessageContent,
  { type: typeof MessageContentType.ToolResult }
>;

export interface MessageConfig {
  idChat: string;
  role: MessageRole;
  audience: MessageAudience;
  content: MessageContent;
  turnId?: string;
  generationId?: string;
  channelMessageId?: string;
}

export interface RestoredMessageConfig {
  id: string;
  idChat: string;
  turnId: string;
  sequence: number;
  role: unknown;
  audience: unknown;
  content: unknown;
  generationId?: string;
  channelMessageId?: string;
  createdAt: Date;
  updatedAt: Date;
}

export class Message {
  id: string;
  idChat: string;
  turnId: string;
  sequence?: number;
  role: MessageRole;
  audience: MessageAudience;
  content: MessageContent;
  generationId?: string;
  channelMessageId?: string;
  createdAt: Date;
  updatedAt: Date;

  constructor(config: MessageConfig) {
    this.id = uuidv4();
    this.idChat = config.idChat;
    this.turnId = config.turnId ?? this.id;
    this.sequence = undefined;
    this.role = config.role;
    this.audience = config.audience;
    this.content = config.content;
    this.generationId = config.generationId;
    this.channelMessageId = config.channelMessageId;
    this.createdAt = new Date();
    this.updatedAt = new Date();
    this.validate();
  }

  static restore(config: RestoredMessageConfig): Message {
    const message = new Message({
      idChat: config.idChat,
      turnId: config.turnId,
      role: config.role as MessageRole,
      audience: config.audience as MessageAudience,
      content: config.content as MessageContent,
      generationId: config.generationId,
      channelMessageId: config.channelMessageId,
    });
    message.id = config.id;
    message.sequence = config.sequence;
    message.createdAt = config.createdAt;
    message.updatedAt = config.updatedAt;
    message.validate();
    return message;
  }

  private validate(): void {
    assertValid(
      this.id && this.idChat && this.turnId,
      "Messages require an ID, chat ID, and turn ID",
    );
    assertValid(
      Number.isSafeInteger(this.sequence ?? 1) && (this.sequence ?? 1) > 0,
      "Message sequence is invalid",
    );
    assertValid(
      Object.values(MessageRole).includes(this.role),
      "Message role is invalid",
    );
    assertValid(
      Object.values(MessageAudience).includes(this.audience),
      "Message audience is invalid",
    );
    assertValid(
      !Number.isNaN(this.createdAt.getTime()) &&
        !Number.isNaN(this.updatedAt.getTime()),
      "Message timestamps are invalid",
    );
    const { role, audience, content } = this;
    assertValid(
      content && typeof content === "object" && "type" in content,
      "Message content is invalid",
    );
    assertValid(
      Object.values(MessageContentType).includes(content.type),
      "Message content type is invalid",
    );
    const isGenerationMessage =
      content.type === MessageContentType.Reasoning ||
      content.type === MessageContentType.ToolCall ||
      content.type === MessageContentType.ToolResult;
    assertValid(
      content.type !== MessageContentType.ToolCall ||
        role === MessageRole.Assistant,
      "Tool calls must use the Assistant role",
    );
    assertValid(
      content.type !== MessageContentType.ToolResult ||
        role === MessageRole.Tool,
      "Tool results must use the Tool role",
    );
    assertValid(
      role !== MessageRole.Tool ||
        content.type === MessageContentType.ToolResult,
      "The Tool role only carries tool result content",
    );
    assertValid(
      !isGenerationMessage || audience === MessageAudience.Model,
      "Reasoning and tool messages must be model-only messages",
    );
    assertValid(
      !isGenerationMessage || this.generationId,
      "Reasoning and tool messages require an AI generation",
    );
    assertValid(
      content.type !== MessageContentType.Reasoning ||
        role === MessageRole.Assistant,
      "Reasoning must use the Assistant role",
    );
    assertValid(
      content.type !== MessageContentType.Command ||
        (role === MessageRole.User && audience === MessageAudience.Channel),
      "Commands must be channel-only user messages",
    );
    assertValid(
      content.type !== MessageContentType.ToolCall ||
        (content.callId && content.name),
      "Tool calls require a call ID and name",
    );
    if (content.type === MessageContentType.ToolResult) {
      assertValid(content.callId, "Tool results require a call ID");
      const outcome = content.outcome as {
        status?: string;
        code?: unknown;
        message?: unknown;
      };
      assertValid(
        Object.values(ToolResultStatus).includes(outcome.status as never),
        "Tool result status is invalid",
      );
      assertValid(
        outcome.status !== ToolResultStatus.Succeeded ||
          (outcome.code === undefined && outcome.message === undefined),
        "A successful tool result cannot carry an error payload",
      );
      assertValid(
        outcome.status === ToolResultStatus.Succeeded ||
          (typeof outcome.code === "string" &&
            typeof outcome.message === "string"),
        "Failed and unknown tool results require a code and message",
      );
    }
    assertValid(
      content.type !== MessageContentType.Audio ||
        (typeof content.mimeType === "string" && content.mimeType),
      "Audio messages require a mime type",
    );
    assertValid(
      content.type !== MessageContentType.Text ||
        typeof content.text === "string",
      "Text messages require text content",
    );
    assertValid(
      content.type !== MessageContentType.Reasoning ||
        typeof content.text === "string",
      "Reasoning messages require text content",
    );
    assertValid(
      content.type !== MessageContentType.Command ||
        (content.raw &&
          content.name &&
          content.arguments &&
          typeof content.arguments === "object"),
      "Command messages require raw text, a name, and arguments",
    );
    assertValid(
      content.type !== MessageContentType.Button ||
        typeof content.text === "string",
      "Button messages require text content",
    );
    assertValid(
      content.type !== MessageContentType.Button ||
        content.options === undefined ||
        (Array.isArray(content.options) &&
          content.options.every((option) => typeof option === "string")),
      "Button options must be strings",
    );
  }

  get isChannelVisible(): boolean {
    return this.audience !== MessageAudience.Model;
  }

  get isModelVisible(): boolean {
    return this.audience !== MessageAudience.Channel;
  }

  get text(): string | undefined {
    if (this.content.type === MessageContentType.Text) {
      return this.content.text;
    }
    if (this.content.type === MessageContentType.Command) {
      return this.content.raw;
    }
    if (
      this.content.type === MessageContentType.Button &&
      this.role === MessageRole.Assistant
    ) {
      return this.content.text;
    }
    return undefined;
  }

  get buttonReply(): string | undefined {
    if (
      this.content.type === MessageContentType.Button &&
      this.role === MessageRole.User
    ) {
      return this.content.text;
    }
    return undefined;
  }

  get buttonReplyOptions(): string[] | undefined {
    return this.content.type === MessageContentType.Button
      ? this.content.options
      : undefined;
  }

  get mediaId(): string | undefined {
    return this.content.type === MessageContentType.Audio
      ? this.content.mediaId
      : undefined;
  }

  get mediaUrl(): string | undefined {
    return this.content.type === MessageContentType.Audio
      ? this.content.mediaUrl
      : undefined;
  }

  get mimeType(): string | undefined {
    return this.content.type === MessageContentType.Audio
      ? this.content.mimeType
      : undefined;
  }

  get transcript(): string | undefined {
    return this.content.type === MessageContentType.Audio
      ? this.content.transcript
      : undefined;
  }

  addAudioTranscriptAndUrl(transcript: string, url: string): void {
    assertValid(
      this.content.type === MessageContentType.Audio,
      "Only audio messages can receive a transcript",
    );
    this.content = { ...this.content, transcript, mediaUrl: url };
    this.updatedAt = new Date();
  }

  toJSON() {
    const { content } = this;
    if (
      content.type === MessageContentType.Reasoning ||
      content.type === MessageContentType.ToolCall ||
      content.type === MessageContentType.ToolResult
    ) {
      throw new ValidationException(
        "Model-only messages cannot be serialized to channel clients",
      );
    }
    let userType: MessageUserType = MessageUserType.User;
    if (this.role === MessageRole.Assistant) userType = MessageUserType.Bot;
    const type: Exclude<typeof content.type, "button"> | "interactive" =
      content.type === MessageContentType.Button ? "interactive" : content.type;
    return {
      id: this.id,
      type,
      userType,
      text: this.text,
      buttonReply: this.buttonReply,
      buttonReplyOptions: this.buttonReplyOptions,
      mediaUrl: this.mediaUrl,
      mimeType: this.mimeType,
      transcript: this.transcript,
      createdAt: this.createdAt.toISOString(),
    };
  }
}
