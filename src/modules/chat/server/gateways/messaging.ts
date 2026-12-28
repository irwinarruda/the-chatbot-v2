import type {
  SendInteractiveButtonMessageDTO,
  SendTextMessageDTO,
} from "~/modules/chat/domain/messaging";

export interface MessagingGateway {
  sendTextMessage(dto: SendTextMessageDTO): Promise<void>;
  sendInteractiveReplyButtonMessage(
    dto: SendInteractiveButtonMessageDTO,
  ): Promise<void>;
  downloadMedia(mediaId: string): Promise<Buffer>;
}
