import type { AssistantMessageOptions, Chat } from "~/modules/chat/domain/chat";
import { ChatChannel } from "~/modules/chat/domain/chat-channel";
import type { Message } from "~/modules/chat/domain/message";
import { MessageContentType } from "~/modules/chat/domain/message-content-type";
import type { SendMessageRecipientDTO } from "~/modules/chat/domain/messaging";
import type { MessagingGateway } from "~/modules/chat/server/gateways/messaging";
import type { WebMessagingGateway } from "~/modules/chat/server/gateways/web-messaging";
import type { WhatsAppMessagingGateway } from "~/modules/chat/server/gateways/whatsapp-messaging";
import type { ChatRepository } from "~/modules/chat/server/repositories/chat.repository";
import {
  MessageLoader,
  MessageTemplate,
} from "~/modules/chat/server/utils/message-loader";
import {
  assertValid,
  ValidationException,
} from "~/shared/domain/domain-errors";

export class ChatDeliveryService {
  constructor(
    private readonly chats: ChatRepository,
    private readonly whatsAppMessaging: WhatsAppMessagingGateway,
    private readonly webMessaging: WebMessagingGateway,
  ) {}

  async sendTextMessage(
    recipient: string | SendMessageRecipientDTO,
    text: string,
    chat?: Chat,
    options?: AssistantMessageOptions,
  ): Promise<void> {
    const dto = toRecipient(recipient);
    const target = await this.requireChat(dto, chat);
    const message = target.addAssistantTextMessage(text, options);
    await this.chats.createMessage(message);
    await this.gatewayFor(dto.channel).sendTextMessage({
      toAddress: dto.toAddress,
      text,
    });
  }

  async sendButtonReplyMessage(
    recipient: string | SendMessageRecipientDTO,
    text: string,
    options: string[],
    chat?: Chat,
    messageOptions?: AssistantMessageOptions,
  ): Promise<void> {
    const dto = toRecipient(recipient);
    const target = await this.requireChat(dto, chat);
    const message = target.addAssistantButtonMessage(
      text,
      options,
      messageOptions,
    );
    await this.chats.createMessage(message);
    await this.gatewayFor(dto.channel).sendInteractiveReplyButtonMessage({
      toAddress: dto.toAddress,
      text,
      buttons: options,
    });
  }

  async sendSignedInMessage(channelAddress: string): Promise<void> {
    await this.sendTextMessage(
      channelAddress,
      MessageLoader.getMessage(MessageTemplate.SignedIn),
    );
  }

  async sendPersisted(
    recipient: SendMessageRecipientDTO,
    text: string,
  ): Promise<void> {
    await this.gatewayFor(recipient.channel).sendTextMessage({
      toAddress: recipient.toAddress,
      text,
    });
  }

  async deliverGenerated(
    recipient: SendMessageRecipientDTO,
    messages: Message[],
  ): Promise<void> {
    const gateway = this.gatewayFor(recipient.channel);
    for (const message of messages) {
      if (message.content.type === MessageContentType.Button) {
        await gateway.sendInteractiveReplyButtonMessage({
          toAddress: recipient.toAddress,
          text: message.content.text,
          buttons: [...(message.content.options ?? [])],
        });
      } else if (message.content.type === MessageContentType.Text) {
        await gateway.sendTextMessage({
          toAddress: recipient.toAddress,
          text: message.content.text,
        });
      }
    }
  }

  gatewayFor(channel: ChatChannel): MessagingGateway {
    switch (channel) {
      case ChatChannel.WhatsApp:
        return this.whatsAppMessaging;
      case ChatChannel.Web:
        return this.webMessaging;
      default:
        throw new ValidationException("Unsupported chat channel");
    }
  }

  private async requireChat(
    recipient: SendMessageRecipientDTO,
    chat?: Chat,
  ): Promise<Chat> {
    const target =
      chat ??
      (await this.chats.findByChannelAddress(
        recipient.toAddress,
        recipient.channel,
      ));
    assertValid(
      target,
      "The user does not have an open chat",
      "Please create a chat first before continuing",
    );
    return target;
  }
}

function toRecipient(
  recipient: string | SendMessageRecipientDTO,
): SendMessageRecipientDTO {
  if (typeof recipient === "string") {
    return { channel: ChatChannel.WhatsApp, toAddress: recipient };
  }
  return recipient;
}
