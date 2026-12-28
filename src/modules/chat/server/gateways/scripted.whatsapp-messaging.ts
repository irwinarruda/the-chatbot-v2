import { randomUUID } from "node:crypto";
import { ChatChannel } from "~/modules/chat/domain/chat-channel";
import type {
  ReceiveMessageDTO,
  ReceiveTextMessageDTO,
} from "~/modules/chat/domain/messaging";
import type { WhatsAppMessagingGateway } from "./whatsapp-messaging";

export class ScriptedWhatsAppMessagingGateway
  implements WhatsAppMessagingGateway
{
  static phoneNumber = "5511984444444";
  static bsuid = "BR.13491208655302741918";
  static fixedChannelMessageId = randomUUID();

  async sendTextMessage(): Promise<void> {}

  async sendInteractiveReplyButtonMessage(): Promise<void> {}

  receiveWhatsAppMessage(data: unknown): ReceiveMessageDTO | undefined {
    if (data && typeof data === "object") {
      const payload = data as Record<string, unknown>;
      if (payload.dualIdWebhook) {
        return {
          fromAddress: ScriptedWhatsAppMessagingGateway.phoneNumber,
          whatsAppBsuid: ScriptedWhatsAppMessagingGateway.bsuid,
          text: "dual id message",
          channel: ChatChannel.WhatsApp,
          channelMessageId: randomUUID(),
        } as ReceiveTextMessageDTO;
      }
      if (payload.bsuidOnlyWebhook) {
        return {
          fromAddress: ScriptedWhatsAppMessagingGateway.bsuid,
          text: "bsuid only message",
          channel: ChatChannel.WhatsApp,
          channelMessageId: randomUUID(),
        } as ReceiveTextMessageDTO;
      }
    }
    const text = typeof data === "string" ? data : JSON.stringify(data);
    const receiveTextMessage: ReceiveTextMessageDTO = {
      fromAddress: ScriptedWhatsAppMessagingGateway.phoneNumber,
      text: text,
      channel: ChatChannel.WhatsApp,
      channelMessageId: text.includes("Second duplicate")
        ? ScriptedWhatsAppMessagingGateway.fixedChannelMessageId
        : randomUUID(),
    };
    return receiveTextMessage;
  }

  validateWebhook(_hubMode: string, _hubVerifyToken: string): boolean {
    return true;
  }

  validateSignature(_signature: string, _rawBody: string): boolean {
    return true;
  }

  async downloadMedia(_mediaId: string): Promise<Buffer> {
    return Buffer.alloc(0);
  }
}
