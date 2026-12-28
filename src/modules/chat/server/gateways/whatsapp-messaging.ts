import type { ReceiveMessageDTO } from "~/modules/chat/domain/messaging";
import type { MessagingGateway } from "./messaging";

export interface WhatsAppMessagingGateway extends MessagingGateway {
  validateSignature(signature: string, rawBody: string): boolean;
  validateWebhook(hubMode: string, hubVerifyToken: string): boolean;
  receiveWhatsAppMessage(data: unknown): ReceiveMessageDTO | undefined;
}
