import { describe, expect, test } from "vitest";
import { ChannelMessageResponseDTO } from "~/modules/chat/contracts/http/chat";

describe("webChatService", () => {
  test("parses message payloads into the shared message shape", () => {
    const messages = [
      ChannelMessageResponseDTO.parse({
        id: "00000000-0000-4000-8000-000000000001",
        type: "interactive",
        userType: "bot",
        text: "Pick an option",
        buttonReplyOptions: ["A", "B"],
        createdAt: "2025-01-02T03:04:05.000Z",
      }),
    ];

    expect(messages).toEqual([
      {
        id: "00000000-0000-4000-8000-000000000001",
        type: "interactive",
        userType: "bot",
        text: "Pick an option",
        buttonReplyOptions: ["A", "B"],
        createdAt: "2025-01-02T03:04:05.000Z",
      },
    ]);
  });

  test("maps nullable wire fields to undefined", () => {
    const message = ChannelMessageResponseDTO.parse({
      id: "00000000-0000-4000-8000-000000000001",
      type: "text",
      userType: "user",
      createdAt: "2025-01-02T03:04:05.000Z",
    });

    expect(message).toEqual({
      id: "00000000-0000-4000-8000-000000000001",
      type: "text",
      userType: "user",
      createdAt: "2025-01-02T03:04:05.000Z",
    });
  });
});
