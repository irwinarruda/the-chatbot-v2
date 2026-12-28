import { v4 as uuidv4 } from "uuid";
import { Chat } from "~/modules/chat/domain/chat";
import { ChatChannel } from "~/modules/chat/domain/chat-channel";
import { parseChatCommand } from "~/modules/chat/domain/chat-command";
import type { ChatPageDTO } from "~/modules/chat/domain/chat-page";
import type { Message } from "~/modules/chat/domain/message";
import { MessageAudience } from "~/modules/chat/domain/message-audience";
import { MessageContentType } from "~/modules/chat/domain/message-content-type";
import { MessageLocale } from "~/modules/chat/domain/message-locale";
import type {
  ReceiveMessageDTO,
  SendMessageRecipientDTO,
} from "~/modules/chat/domain/messaging";
import type { SpeechToTextGateway } from "~/modules/chat/server/gateways/speech-to-text";
import type { StorageGateway } from "~/modules/chat/server/gateways/storage";
import type { WebMessagingGateway } from "~/modules/chat/server/gateways/web-messaging";
import type { WhatsAppMessagingGateway } from "~/modules/chat/server/gateways/whatsapp-messaging";
import type { ChatRepository } from "~/modules/chat/server/repositories/chat.repository";
import type {
  AiAgentService,
  ChatResponseProgressListener,
} from "~/modules/chat/server/services/ai-agent.service";
import type { ChatCommandService } from "~/modules/chat/server/services/chat-command.service";
import type { ChatDeliveryService } from "~/modules/chat/server/services/chat-delivery.service";
import { audioExtensionFor } from "~/modules/chat/server/utils/audio-extension";
import {
  MessageLoader,
  MessageTemplate,
} from "~/modules/chat/server/utils/message-loader";
import type { AuthService } from "~/modules/identity/server/services/auth.service";
import type { DatabaseGateway } from "~/server/shared/database/database";
import {
  AppError,
  UnauthorizedException,
} from "~/server/shared/errors/application-errors";
import {
  isExpectedFailure,
  toExceptionAttributes,
} from "~/server/shared/errors/exception-attributes";
import {
  type LoggerGateway,
  LogSeverity,
} from "~/server/shared/gateways/logger";
import { assertValid } from "~/shared/domain/domain-errors";

const webChatPageTurns = 20;

export class MessagingService {
  constructor(
    private readonly database: DatabaseGateway,
    private readonly chats: ChatRepository,
    private readonly delivery: ChatDeliveryService,
    private readonly commands: ChatCommandService,
    private readonly agent: AiAgentService,
    private readonly auth: AuthService,
    private readonly whatsAppMessaging: WhatsAppMessagingGateway,
    private readonly webMessaging: WebMessagingGateway,
    private readonly storage: StorageGateway,
    private readonly speechToText: SpeechToTextGateway,
    private readonly isDevelopment: boolean,
    private readonly logger: LoggerGateway,
  ) {}

  async receiveWhatsAppMessage(
    rawBody: string,
    signature?: string,
  ): Promise<void> {
    if (
      !signature ||
      !this.whatsAppMessaging.validateSignature(signature, rawBody)
    ) {
      throw new UnauthorizedException(
        "Invalid Signature",
        "Please check your request signature.",
      );
    }
    const data = JSON.parse(rawBody);
    const receiveMessage = this.whatsAppMessaging.receiveWhatsAppMessage(data);
    if (!receiveMessage) return;
    await this.listenToMessage(receiveMessage);
  }

  async receiveWebMessage(
    webAddress: string,
    body: unknown,
    onProgress?: ChatResponseProgressListener,
    locale: MessageLocale = MessageLocale.PtBr,
  ): Promise<ChatPageDTO | undefined> {
    const receiveMessage = await this.webMessaging.receiveWebMessage(
      webAddress,
      body,
    );
    await this.listenToMessage(receiveMessage, onProgress, locale);
    return this.getWebChatPage(receiveMessage.fromAddress);
  }

  async listenToMessage(
    receiveMessage: ReceiveMessageDTO,
    onProgress?: ChatResponseProgressListener,
    locale: MessageLocale = MessageLocale.PtBr,
  ): Promise<void> {
    const { channelMessageId } = receiveMessage;
    if (await this.chats.hasChannelMessage(channelMessageId)) return;
    if (!(await this.isAllowedSender(receiveMessage))) return;
    let chat = await this.chats.findUncompactedByChannelAddress(
      receiveMessage.fromAddress,
      receiveMessage.channel,
    );
    const isNewChat = !chat;
    chat ??= new Chat();
    chat.setChannelAddress(receiveMessage.channel, receiveMessage.fromAddress);
    if (!isNewChat) await this.chats.saveChannelAddress(chat);
    const message = addReceivedMessage(chat, receiveMessage);
    const isCreated = isNewChat
      ? await this.database.transaction(async (sql) => {
          await this.chats.create(chat, sql);
          return this.chats.createMessage(message, sql);
        })
      : await this.chats.createMessage(message);
    if (!isCreated) return;
    if (!chat.idUser) {
      const user =
        chat.channel === ChatChannel.Web
          ? await this.auth.getUserByEmail(receiveMessage.fromAddress)
          : await this.auth.getUserByChatChannelAddress(
              receiveMessage.fromAddress,
            );
      if (!user) {
        if (chat.channel === ChatChannel.Web) return;
        await this.sendLoginMessage(chat, receiveMessage);
        return;
      }
      chat.addUser(user.id);
      await this.chats.save(chat);
    }
    await this.respondToMessage(
      chat,
      message,
      receiveMessage.channel,
      onProgress,
      locale,
    );
  }

  async respondToMessage(
    chat: Chat,
    message: Message,
    channel: ChatChannel,
    onProgress?: ChatResponseProgressListener,
    locale: MessageLocale = MessageLocale.PtBr,
  ): Promise<void> {
    const recipient: SendMessageRecipientDTO = {
      channel,
      toAddress: chat.getChannelAddress(),
    };
    try {
      if (message.content.type === MessageContentType.Command) {
        await this.commands.run(chat, message, recipient, locale);
        return;
      }
      if (message.content.type === MessageContentType.Audio) {
        const { mediaId, mimeType } = message.content;
        if (!mediaId || !mimeType) return;
        const audio = { mediaId, mimeType };
        await this.transcribe(chat, message, audio, recipient, locale);
      }
      await this.agent.run(chat, message, recipient, onProgress);
    } catch (error) {
      await this.reportFailure(chat, message, recipient, locale, error);
    }
  }

  validateWebhook(hubMode: string, hubVerifyToken: string): void {
    assertValid(
      this.whatsAppMessaging.validateWebhook(hubMode, hubVerifyToken),
      "The provided token did not match",
    );
  }

  async getWebChatPage(
    webAddress: string,
    before?: number,
  ): Promise<ChatPageDTO | undefined> {
    return this.chats.findPageByWebAddress(
      webAddress,
      webChatPageTurns,
      before,
    );
  }

  private async isAllowedSender(
    receiveMessage: ReceiveMessageDTO,
  ): Promise<boolean> {
    if (receiveMessage.channel === ChatChannel.Web) return true;
    return this.chats.isAllowlisted(
      receiveMessage.channel,
      receiveMessage.fromAddress,
    );
  }

  private async transcribe(
    chat: Chat,
    message: Message,
    audio: { mediaId: string; mimeType: string },
    recipient: SendMessageRecipientDTO,
    locale: MessageLocale,
  ): Promise<void> {
    await this.delivery.sendTextMessage(
      recipient,
      MessageLoader.getMessage(
        MessageTemplate.ProcessingAudio,
        undefined,
        locale,
      ),
      chat,
      { audience: MessageAudience.Channel },
    );
    const gateway = this.delivery.gatewayFor(recipient.channel);
    const content = await gateway.downloadMedia(audio.mediaId);
    const mimeType = audio.mimeType.split(";")[0].trim().toLowerCase();
    const url = await this.storage.uploadFile({
      key: `audio/${chat.id}/${uuidv4()}${audioExtensionFor(mimeType)}`,
      content,
      contentType: mimeType,
    });
    const transcript = await this.speechToText.transcribe({
      audioStream: content,
      mimeType,
    });
    message.addAudioTranscriptAndUrl(transcript, url);
    await this.chats.saveMessage(message);
  }

  private async reportFailure(
    chat: Chat,
    message: Message,
    recipient: SendMessageRecipientDTO,
    locale: MessageLocale,
    error: unknown,
  ): Promise<void> {
    this.logger.emit({
      name: "chat.response.failed",
      severity: isExpectedFailure(error) ? LogSeverity.Warn : LogSeverity.Error,
      message: `Chat response failed on ${recipient.channel}`,
      attributes: {
        "chat.channel": recipient.channel,
        "chat.message.type": message.content.type,
        ...toExceptionAttributes(error),
      },
    });
    const template = this.agent.hasPossibleWrite(chat, message.turnId)
      ? MessageTemplate.ReplyFailedAfterWrite
      : MessageTemplate.UnexpectedError;
    let text =
      error instanceof AppError
        ? `⚠️ ${error.message}\n${error.action}`
        : MessageLoader.getMessage(template, undefined, locale);
    if (this.isDevelopment) {
      const detail =
        error instanceof Error
          ? `${error.message}${error.stack ? `\n${error.stack}` : ""}`
          : String(error);
      text = `${text}\n\n${detail}`;
    }
    await this.delivery.sendTextMessage(recipient, text, chat, {
      turnId: message.turnId,
      audience: MessageAudience.Both,
    });
  }

  private async sendLoginMessage(
    chat: Chat,
    receiveMessage: ReceiveMessageDTO,
  ): Promise<void> {
    const loginUrl = await this.auth.getAppLoginUrl(receiveMessage.fromAddress);
    await this.delivery.sendTextMessage(
      { channel: ChatChannel.WhatsApp, toAddress: receiveMessage.fromAddress },
      MessageLoader.getMessage(MessageTemplate.ThankYou, {
        loginUrl,
      }),
      chat,
    );
  }
}

function addReceivedMessage(chat: Chat, received: ReceiveMessageDTO): Message {
  const { channelMessageId } = received;
  if ("text" in received) {
    const command = parseChatCommand(received.text);
    if (command) {
      return chat.addUserCommandMessage(
        command.raw,
        command.name,
        command.arguments,
        channelMessageId,
      );
    }
    return chat.addUserTextMessage(received.text, channelMessageId);
  }
  if ("buttonReply" in received) {
    return chat.addUserButtonMessage(received.buttonReply, channelMessageId);
  }
  if ("mediaId" in received) {
    return chat.addUserAudioMessage(
      received.mediaId,
      received.mimeType,
      channelMessageId,
    );
  }
  return chat.addUserTextMessage("", channelMessageId);
}
