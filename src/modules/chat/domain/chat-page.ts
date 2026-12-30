import type { Chat } from "./chat";

export type ChatPageDTO = {
  chat: Chat;
  olderCursor?: number;
};
