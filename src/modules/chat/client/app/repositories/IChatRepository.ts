import type {
  ChatResponseProgressEventDTO,
  SendWebMessageRequestDTO,
  WebChatDTO,
} from "~/modules/chat/contracts/http/chat";

export type SendWebAudioDTO = {
  blob: Blob;
  mimeType: string;
  clientMessageId: string;
};

export type ChatProgressListener = (
  event: ChatResponseProgressEventDTO,
) => void;

export interface IChatRepository {
  getChat(before?: number): Promise<WebChatDTO>;
  sendMessage(
    dto: SendWebMessageRequestDTO,
    onProgress?: ChatProgressListener,
  ): Promise<WebChatDTO | undefined>;
  sendAudio(
    dto: SendWebAudioDTO,
    onProgress?: ChatProgressListener,
  ): Promise<WebChatDTO | undefined>;
}
