import { DemoNow, mockDb } from "~/client/mock/db";
import type {
  IChatRepository,
  SendWebAudioDTO,
} from "~/modules/chat/client/app/repositories/IChatRepository";
import type { SendWebMessageRequestDTO } from "~/modules/chat/contracts/http/chat";

export class TestChatRepository implements IChatRepository {
  async getChat() {
    return mockDb.chat;
  }

  async sendMessage(dto: SendWebMessageRequestDTO) {
    const isReply = "buttonReply" in dto;
    const text = isReply ? dto.buttonReply : dto.text;
    mockDb.chat.messages.push(
      {
        ...dto,
        id: crypto.randomUUID(),
        type: isReply ? "interactive" : "text",
        userType: "user",
        isAnswered: true,
        createdAt: DemoNow,
      },
      {
        id: crypto.randomUUID(),
        type: "text",
        userType: "bot",
        text: `This is demo mode, so nothing was sent. You said: *${text}*`,
        createdAt: DemoNow,
      },
    );
    return mockDb.chat;
  }

  async sendAudio(dto: SendWebAudioDTO) {
    mockDb.chat.messages.push(
      {
        id: crypto.randomUUID(),
        clientMessageId: dto.clientMessageId,
        type: "audio",
        userType: "user",
        mediaUrl: URL.createObjectURL(dto.blob),
        mimeType: dto.mimeType,
        isAnswered: true,
        createdAt: DemoNow,
      },
      {
        id: crypto.randomUUID(),
        type: "text",
        userType: "bot",
        text: "Audio is not transcribed in demo mode.",
        createdAt: DemoNow,
      },
    );
    return mockDb.chat;
  }
}
