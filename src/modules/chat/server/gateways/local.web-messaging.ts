import { ChatChannel } from "~/modules/chat/domain/chat-channel";
import type {
  ReceiveMessageDTO,
  ReceiveMessageMetadataDTO,
  WebIncomingMessageBodyDTO,
} from "~/modules/chat/domain/messaging";
import { NotFoundException } from "~/server/shared/errors/application-errors";
import {
  assertValid,
  ValidationException,
} from "~/shared/domain/domain-errors";
import type { WebMessagingGateway } from "./web-messaging";

export class LocalWebMessagingGateway implements WebMessagingGateway {
  private readonly mediaById = new Map<string, Buffer>();

  async receiveWebMessage(
    webAddress: string,
    body: unknown,
  ): Promise<ReceiveMessageDTO> {
    const message = this.parseIncomingMessageBody(body);
    const metadata: ReceiveMessageMetadataDTO = {
      fromAddress: webAddress.toLowerCase(),
      channel: ChatChannel.Web,
      channelMessageId: message.clientMessageId,
    };
    if ("audioBuffer" in message) {
      const mediaId = crypto.randomUUID();
      this.mediaById.set(mediaId, message.audioBuffer);
      return { ...metadata, mediaId, mimeType: message.mimeType };
    }
    if ("buttonReply" in message) {
      return { ...metadata, buttonReply: message.buttonReply };
    }
    return { ...metadata, text: message.text };
  }

  async sendTextMessage(): Promise<void> {}

  async sendInteractiveReplyButtonMessage(): Promise<void> {}

  async downloadMedia(mediaId: string): Promise<Buffer> {
    const mediaBytes = this.mediaById.get(mediaId);
    if (!mediaBytes) {
      throw new NotFoundException(
        "Audio file was not found in the web media store",
      );
    }
    return mediaBytes;
  }

  private parseIncomingMessageBody(body: unknown): WebIncomingMessageBodyDTO {
    assertValid(
      body && typeof body === "object",
      "Request body must be a JSON object",
      "Provide a text, button reply, or audio payload.",
    );
    const payload = body as Record<string, unknown>;
    if ("audioBuffer" in payload || "mimeType" in payload) {
      if (
        Buffer.isBuffer(payload.audioBuffer) &&
        typeof payload.mimeType === "string" &&
        typeof payload.clientMessageId === "string"
      ) {
        return {
          audioBuffer: payload.audioBuffer,
          mimeType: payload.mimeType,
          clientMessageId: payload.clientMessageId,
        };
      }
      throw new ValidationException(
        "Request body must contain a valid web audio payload",
        "Provide a valid audioBuffer and mimeType payload.",
      );
    }
    if (
      "text" in payload &&
      typeof payload.text === "string" &&
      typeof payload.clientMessageId === "string"
    ) {
      return { text: payload.text, clientMessageId: payload.clientMessageId };
    }
    if (
      "buttonReply" in payload &&
      typeof payload.buttonReply === "string" &&
      typeof payload.clientMessageId === "string"
    ) {
      return {
        buttonReply: payload.buttonReply,
        clientMessageId: payload.clientMessageId,
      };
    }
    throw new ValidationException(
      "Request body must contain a valid web message payload",
      "Provide either a text, button reply, or audio payload.",
    );
  }
}
