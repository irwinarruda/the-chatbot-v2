import type { ChatChannel } from "./chat-channel";

export type SendTextMessageDTO = {
  toAddress: string;
  text: string;
};

export type SendInteractiveButtonMessageDTO = {
  toAddress: string;
  text: string;
  buttons: string[];
};

export type ReceiveMessageMetadataDTO = {
  fromAddress: string;
  whatsAppBsuid?: string;
  channelMessageId: string;
  channel: ChatChannel;
};

export type ReceiveTextMessageDTO = ReceiveMessageMetadataDTO & {
  text: string;
};

export type ReceiveInteractiveButtonMessageDTO = ReceiveMessageMetadataDTO & {
  buttonReply: string;
};

export type ReceiveAudioMessageDTO = ReceiveMessageMetadataDTO & {
  mediaId: string;
  mimeType: string;
};

export type ReceiveMessageDTO =
  | ReceiveTextMessageDTO
  | ReceiveInteractiveButtonMessageDTO
  | ReceiveAudioMessageDTO;

export type WebIncomingMessageBodyDTO =
  | {
      text: string;
      clientMessageId: string;
    }
  | {
      buttonReply: string;
      clientMessageId: string;
    }
  | {
      audioBuffer: Buffer;
      mimeType: string;
      clientMessageId: string;
    };

export type SendMessageRecipientDTO = {
  channel: ChatChannel;
  toAddress: string;
};
