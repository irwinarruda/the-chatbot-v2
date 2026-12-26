import type { Chat } from "./chat";

export interface ChatPageDTO {
  chat: Chat;
  olderCursor?: number;
}
