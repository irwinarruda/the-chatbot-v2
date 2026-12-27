import { afterEach, describe, expect, test, vi } from "vitest";
import { MessageContentType } from "~/domain/chat/message-content-type";
import { MessageRole } from "~/domain/chat/message-role";
import { ReasoningEffort } from "~/domain/chat/reasoning-effort";
import { ValidationException } from "~/domain/shared/domain-errors";
import type { AiCredentialStore } from "~/server/modules/chat/gateways/ai-credential-store";
import {
  type AiCredentialStoreFactory,
  PiAiChatGateway,
} from "~/server/modules/chat/gateways/pi.ai-chat";

function createGateway() {
  return new PiAiChatGateway({
    provider: "zai",
    apiKey: "test",
    model: "glm-5.2",
  });
}

const encoder = new TextEncoder();
const replyChunk = `data: ${JSON.stringify({
  id: "test-completion",
  object: "chat.completion.chunk",
  created: 1,
  model: "glm-5.2",
  choices: [{ index: 0, delta: { content: "Done" }, finish_reason: "stop" }],
})}\n\n`;

function streamOf(start: (stream: ReadableStreamDefaultController) => void) {
  return new Response(new ReadableStream({ start }), {
    headers: { "Content-Type": "text/event-stream" },
  });
}

async function reply() {
  return streamOf((stream) => {
    stream.enqueue(encoder.encode(`${replyChunk}data: [DONE]\n\n`));
    stream.close();
  });
}

function answerAfter(ms: number): typeof fetch {
  return (_url, init) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => resolve(reply()), ms);
      init?.signal?.addEventListener("abort", () => {
        clearTimeout(timer);
        reject(init.signal?.reason);
      });
    });
}

function complete(
  signal?: AbortSignal,
  reasoningEffort: ReasoningEffort = ReasoningEffort.Off,
) {
  const gateway = createGateway();
  return gateway.complete(
    {
      idUser: "test-user",
      model: gateway.getDefaultModel(),
      channelAddress: "user@example.com",
      messages: [
        {
          role: MessageRole.User,
          content: { type: MessageContentType.Text, text: "hello" },
          timestamp: 1,
        },
      ],
      tools: [],
      reasoningEffort,
    },
    undefined,
    signal,
  );
}

describe("PiAiChatGateway when the provider fails", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  test.each([
    ["a rate limit", async () => new Response("{}", { status: 429 })],
    ["an outage", async () => new Response("{}", { status: 503 })],
    ["a dropped connection", () => Promise.reject(new TypeError("dropped"))],
  ])("asks again after %s", async (_failure, fail) => {
    vi.useFakeTimers();
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockImplementationOnce(fail)
      .mockImplementationOnce(fail)
      .mockImplementation(reply);
    const completion = complete();
    await vi.advanceTimersByTimeAsync(5_000);
    await expect(completion).resolves.toMatchObject({
      items: [{ text: "Done" }],
    });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  test("gives up after the third failed attempt", async () => {
    vi.useFakeTimers();
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => new Response("{}", { status: 503 }));
    const completion = expect(complete()).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(120_000);
    await completion;
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  test("does not ask again when the credential is refused", async () => {
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => new Response("{}", { status: 401 }));
    await expect(complete()).rejects.toThrow(ValidationException);
    expect(fetch).toHaveBeenCalledOnce();
  });

  test("asks again when the provider never starts answering", async () => {
    vi.useFakeTimers();
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockImplementationOnce(answerAfter(600_000))
      .mockImplementation(reply);
    const completion = complete();
    await vi.advanceTimersByTimeAsync(50_000);
    await expect(completion).resolves.toMatchObject({
      items: [{ text: "Done" }],
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  test("lets a reasoning model start late", async () => {
    vi.useFakeTimers();
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(answerAfter(110_000));
    const completion = complete(undefined, ReasoningEffort.High);
    await vi.advanceTimersByTimeAsync(111_000);
    await expect(completion).resolves.toMatchObject({
      items: [{ text: "Done" }],
    });
    expect(fetch).toHaveBeenCalledOnce();
  });

  test("stops asking once the request is aborted", async () => {
    const abort = new AbortController();
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      setTimeout(() => abort.abort(), 10);
      return new Response("{}", { status: 503 });
    });
    await expect(complete(abort.signal)).rejects.toThrow(ValidationException);
    expect(fetch).toHaveBeenCalledOnce();
  });

  test("does not replay an answer that broke midway", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      streamOf((stream) => {
        stream.enqueue(encoder.encode(replyChunk));
        stream.error(new TypeError("terminated"));
      }),
    );
    await expect(complete()).rejects.toThrow(ValidationException);
    expect(fetch).toHaveBeenCalledOnce();
  });

  test("ends an answer that stalls midway when the request is aborted", async () => {
    const abort = new AbortController();
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) =>
      streamOf((stream) => {
        stream.enqueue(encoder.encode(replyChunk));
        init?.signal?.addEventListener("abort", () =>
          stream.error(init.signal?.reason),
        );
        setTimeout(() => abort.abort(), 10);
      }),
    );
    await expect(complete(abort.signal)).rejects.toThrow(ValidationException);
  });
});

describe("PiAiChatGateway", () => {
  test("starts with GLM-5.2 on the China Coding Plan", async () => {
    const gateway = new PiAiChatGateway({
      provider: "zai-coding-cn",
      apiKey: "test",
      model: "glm-5.2",
    });
    const selection = gateway.getDefaultModel();

    expect(selection).toEqual({ provider: "zai-coding-cn", model: "glm-5.2" });
    expect(gateway.getContextWindowTokens(selection)).toBe(1_000_000);
    expect(gateway.getMaxOutputTokens(selection)).toBe(131_072);
    expect(gateway.getSupportedReasoningEfforts(selection)).toEqual([
      ReasoningEffort.Off,
      ReasoningEffort.High,
      ReasoningEffort.Max,
    ]);
    await expect(gateway.getAvailableModels("test-user")).resolves.toEqual(
      expect.arrayContaining([
        { provider: "zai-coding-cn", model: "glm-5.2" },
        { provider: "zai-coding-cn", model: "glm-5.3" },
      ]),
    );
  });

  test.each(["environment", "stored"])(
    "routes GLM-5.2 through the China endpoint with %s credentials",
    async (source) => {
      const credentials: AiCredentialStore = {
        read: async (providerId) => {
          if (providerId !== "zai-coding-cn") return undefined;
          return { type: "api_key", key: "stored-cn-key" };
        },
        list: async () => [{ providerId: "zai-coding-cn", type: "api_key" }],
        modify: async (_providerId, update) => update(undefined),
        delete: async () => {},
      };
      let credentialStores: AiCredentialStoreFactory | undefined;
      let expectedKey = "environment-cn-key";
      if (source === "stored") {
        credentialStores = { create: () => credentials };
        expectedKey = "stored-cn-key";
      }
      const gateway = new PiAiChatGateway(
        {
          provider: "zai-coding-cn",
          apiKey: "environment-cn-key",
          model: "glm-5.2",
        },
        credentialStores,
      );
      const chunk = {
        id: "test-completion",
        object: "chat.completion.chunk",
        created: 1,
        model: "glm-5.2",
        choices: [
          {
            index: 0,
            delta: { content: "China plan reply" },
            finish_reason: "stop",
          },
        ],
      };
      const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(
        new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`, {
          headers: { "Content-Type": "text/event-stream" },
        }),
      );
      try {
        await expect(
          gateway.generateText(
            "test-user",
            gateway.getDefaultModel(),
            "system",
            "hello",
          ),
        ).resolves.toBe("China plan reply");
        expect(fetch).toHaveBeenCalledOnce();
        const [url, options] = fetch.mock.calls[0];
        expect(String(url)).toBe(
          "https://open.bigmodel.cn/api/coding/paas/v4/chat/completions",
        );
        expect(new Headers(options?.headers).get("authorization")).toBe(
          `Bearer ${expectedKey}`,
        );
        expect(JSON.parse(String(options?.body))).toMatchObject({
          model: "glm-5.2",
        });
      } finally {
        fetch.mockRestore();
      }
    },
  );

  test("uses the selected model native output capacity", () => {
    const gateway = createGateway();
    const model = gateway.getDefaultModel();

    expect(gateway.getMaxOutputTokens(model)).toBe(131_072);
  });

  test("exposes only distinct provider reasoning levels", () => {
    const gateway = createGateway();

    expect(
      gateway.getSupportedReasoningEfforts(gateway.getDefaultModel()),
    ).toEqual([ReasoningEffort.Off, ReasoningEffort.High, ReasoningEffort.Max]);
  });

  test("exposes GLM-5.3 models from the Z.AI catalog", async () => {
    const gateway = createGateway();

    await expect(gateway.getAvailableModels("test-user")).resolves.toEqual(
      expect.arrayContaining([
        { provider: "zai", model: "glm-5.3" },
        { provider: "zai", model: "glm-5.3-flash" },
      ]),
    );
    expect(
      gateway.getSupportedReasoningEfforts({
        provider: "zai",
        model: "glm-5.3",
      }),
    ).toEqual([ReasoningEffort.Low, ReasoningEffort.High, ReasoningEffort.Max]);
  });

  test("exposes each model ID once across configured providers", async () => {
    const credentials: AiCredentialStore = {
      read: async (providerId) => {
        if (providerId !== "openai-codex") return undefined;
        return {
          type: "oauth",
          refresh: "refresh-token",
          access: "access-token",
          expires: Date.now() + 60_000,
        };
      },
      list: async () => [{ providerId: "openai-codex", type: "oauth" }],
      modify: async (_providerId, update) =>
        update({
          type: "oauth",
          refresh: "refresh-token",
          access: "access-token",
          expires: Date.now() + 60_000,
        }),
      delete: async () => {},
    };
    const gateway = new PiAiChatGateway(
      {
        provider: "openai",
        apiKey: "test",
        model: "gpt-5.4",
      },
      { create: () => credentials },
    );

    const models = await gateway.getAvailableModels("test-user");

    expect(models.filter((model) => model.model === "gpt-5.4")).toEqual([
      { provider: "openai", model: "gpt-5.4" },
    ]);
    expect(new Set(models.map((model) => model.model)).size).toBe(
      models.length,
    );
  });

  test("input estimates exclude repeated response-only generation metadata", () => {
    const gateway = createGateway();
    const generation = {
      id: crypto.randomUUID(),
      provider: "zai",
      model: "glm-5.2",
      api: "openai-completions",
      finishReason: "stop",
      usage: {
        input: 100_000,
        output: 100_000,
        cacheRead: 100_000,
        cacheWrite: 100_000,
        totalTokens: 400_000,
        cost: {
          input: 100,
          output: 100,
          cacheRead: 100,
          cacheWrite: 100,
          total: 400,
        },
      },
      diagnostics: ["x".repeat(10_000)],
      timestamp: 1,
    };
    const messages = [
      {
        role: MessageRole.Assistant,
        content: { type: MessageContentType.Text, text: "Short answer" },
        generation,
        timestamp: 1,
      },
    ];
    const withMetadata = gateway.estimateInputTokens({
      idUser: "test-user",
      model: gateway.getDefaultModel(),
      channelAddress: "user@example.com",
      messages,
      tools: [],
    });
    const withoutMetadata = gateway.estimateInputTokens({
      idUser: "test-user",
      model: gateway.getDefaultModel(),
      channelAddress: "user@example.com",
      messages: [
        {
          ...messages[0],
          generation: {
            id: generation.id,
            finishReason: generation.finishReason,
            timestamp: generation.timestamp,
          },
        },
      ],
      tools: [],
    });

    expect(withMetadata).toBe(withoutMetadata);
  });

  test("provider failures name the model and never carry raw credential response details", async () => {
    const secretResponse = JSON.stringify({
      access_token: "access-secret-value",
      refresh_token: "refresh-secret-value",
      authorization_code: "authorization-secret-value",
      api_key: "provider-specific-secret-value",
    });
    const credentials: AiCredentialStore = {
      read: async () => {
        throw new Error(secretResponse);
      },
      list: async () => [{ providerId: "openai-codex", type: "oauth" }],
      modify: async () => {
        throw new Error(secretResponse);
      },
      delete: async () => {},
    };
    const gateway = new PiAiChatGateway(
      {
        provider: "openai-codex",
        model: "gpt-5.6-luna",
      },
      { create: () => credentials },
    );
    const failure = await gateway
      .generateText("test-user", gateway.getDefaultModel(), "system", "user")
      .catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ValidationException);
    expect(failure).toMatchObject({
      message: "The openai-codex provider could not complete the request",
      cause: new Error("openai-codex/gpt-5.6-luna: request_failed"),
    });
  });
});
