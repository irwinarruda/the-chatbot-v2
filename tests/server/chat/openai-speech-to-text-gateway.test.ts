import { afterEach, describe, expect, test, vi } from "vitest";
import { OpenAiSpeechToTextGateway } from "~/server/modules/chat/gateways/openai.speech-to-text";

describe("OpenAiSpeechToTextGateway", () => {
  afterEach(() => vi.unstubAllGlobals());

  test("reports a failed transcription by its status, without the provider response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: { message: "Incorrect API key provided: sk-secret-part" },
          }),
          { status: 401, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );
    const gateway = new OpenAiSpeechToTextGateway({
      apiKey: "sk-test",
      speechModel: "whisper-1",
    });

    const failure = await gateway
      .transcribeAsync({
        audioStream: Buffer.from("audio"),
        mimeType: "audio/ogg",
      })
      .catch((error: unknown) => error);

    expect(failure).toEqual(
      new Error("OpenAI transcription failed with status 401"),
    );
    expect((failure as Error).cause).toBeUndefined();
  });
});
