import type { ReceiveMessageDTO } from "~/modules/chat/domain/messaging";
import type { MessagingGateway } from "./messaging";

export type WebMessagingGateway = MessagingGateway & {
  receiveWebMessage(
    webAddress: string,
    body: unknown,
  ): Promise<ReceiveMessageDTO>;
};
