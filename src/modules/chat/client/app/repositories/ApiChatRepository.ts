import type { ApiClient } from "~/client/shared/app/gateways/ApiClient";
import { ApiError } from "~/client/shared/error/ApiError";
import type {
  ChatProgressListener,
  IChatRepository,
  SendWebAudioDTO,
} from "~/modules/chat/client/app/repositories/IChatRepository";
import {
  type SendWebMessageRequestDTO,
  type WebChatDTO,
  WebChatResponseEventDTO,
} from "~/modules/chat/contracts/http/chat";
import { chatEndpoints } from "~/modules/chat/contracts/http/chat-endpoints";

const streamIdleTimeoutMs = 45_000;

export class ApiChatRepository implements IChatRepository {
  constructor(private readonly client: ApiClient) {}

  async getChat(before?: number) {
    return this.client.call(chatEndpoints.getMessages, { query: { before } });
  }

  async sendMessage(
    dto: SendWebMessageRequestDTO,
    onProgress?: ChatProgressListener,
  ): Promise<WebChatDTO | undefined> {
    return sendThroughWebChatStream(
      this.client,
      "/api/v1/web/messages",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dto),
      },
      onProgress,
    );
  }

  async sendAudio(
    dto: SendWebAudioDTO,
    onProgress?: ChatProgressListener,
  ): Promise<WebChatDTO | undefined> {
    return sendThroughWebChatStream(
      this.client,
      "/api/v1/web/audio",
      {
        method: "POST",
        headers: {
          "Content-Type": dto.mimeType,
          "X-Client-Message-Id": dto.clientMessageId,
        },
        body: dto.blob,
      },
      onProgress,
    );
  }
}

async function sendThroughWebChatStream(
  client: ApiClient,
  url: string,
  options: RequestInit,
  onProgress?: ChatProgressListener,
) {
  const response = await openWebChatStream(client, url, options);
  if (!response?.body) return undefined;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let snapshot: WebChatDTO | undefined;
  function parseLine(line: string) {
    if (!line.trim()) return;
    const event = WebChatResponseEventDTO.parse(JSON.parse(line));
    if (event.type === "error") {
      throw new ApiError(event.message, 500);
    }
    if (event.type === "snapshot") {
      snapshot = event.chat;
      return;
    }
    onProgress?.(event);
  }
  try {
    while (true) {
      const chunk = await readWebChatStreamChunk(reader);
      if (!chunk) return undefined;
      buffer += decoder.decode(chunk.value, { stream: !chunk.done });
      let lineEnd = buffer.indexOf("\n");
      while (lineEnd >= 0) {
        parseLine(buffer.slice(0, lineEnd));
        buffer = buffer.slice(lineEnd + 1);
        lineEnd = buffer.indexOf("\n");
      }
      if (chunk.done) return snapshot;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

async function openWebChatStream(
  client: ApiClient,
  url: string,
  options: RequestInit,
) {
  try {
    return await client.request(url, options);
  } catch (error) {
    if (error instanceof TypeError) return undefined;
    throw error;
  }
}

async function readWebChatStreamChunk(
  reader: ReadableStreamDefaultReader<Uint8Array>,
) {
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      reader.read(),
      new Promise<undefined>((resolve) => {
        idleTimer = setTimeout(() => resolve(undefined), streamIdleTimeoutMs);
      }),
    ]);
  } catch (error) {
    if (error instanceof TypeError) return undefined;
    throw error;
  } finally {
    clearTimeout(idleTimer);
  }
}
