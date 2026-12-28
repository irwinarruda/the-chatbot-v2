import type { ReceiveMessageDTO } from "~/modules/chat/domain/messaging";
import type { MessagingGateway } from "./messaging";

export interface WebMessagingGateway extends MessagingGateway {
  receiveWebMessage(
    webAddress: string,
    body: unknown,
  ): Promise<ReceiveMessageDTO>;
}
