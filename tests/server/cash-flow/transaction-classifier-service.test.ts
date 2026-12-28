import { vi } from "vitest";
import { TransactionClassifierService } from "~/modules/cash-flow/server/services/transaction-classifier.service";
import type { AiModelSelectionDTO } from "~/modules/chat/domain/ai-chat";
import { ScriptedAiChatGateway } from "~/modules/chat/server/gateways/scripted.ai-chat";
import { LogSeverity } from "~/server/shared/gateways/logger";
import { MemoryLoggerGateway } from "~/server/shared/gateways/memory.logger";
import { ValidationException } from "~/shared/domain/domain-errors";

class AnsweringAiChatGateway extends ScriptedAiChatGateway {
  constructor(private answer: (signal?: AbortSignal) => Promise<string>) {
    super();
  }

  override generateText(
    _idUser: string,
    _model: AiModelSelectionDTO,
    _systemPrompt: string,
    _userText: string,
    signal?: AbortSignal,
  ): Promise<string> {
    return this.answer(signal);
  }
}

function classify(answer: (signal?: AbortSignal) => Promise<string>) {
  const logger = new MemoryLoggerGateway();
  const classifier = new TransactionClassifierService(
    new AnsweringAiChatGateway(answer),
    logger,
  );
  const classification = classifier.classifyTransaction(
    "Expense",
    "Lunch at the corner bakery",
    42,
    ["Food"],
    ["Checking"],
    "user-1",
  );
  return { classification, logger };
}

describe("TransactionClassifierService", () => {
  test("logs the provider failure it replaces with its own message", async () => {
    const providerFailure = new ValidationException(
      "The openai provider could not complete the request",
    );
    providerFailure.cause = new Error("openai/gpt: request_failed");
    const { classification, logger } = classify(() =>
      Promise.reject(providerFailure),
    );

    await expect(classification).rejects.toThrow(
      "Could not determine classification or bank account.",
    );
    expect(logger.events).toEqual([
      expect.objectContaining({
        name: "transaction.classification.failed",
        severity: LogSeverity.Warn,
        attributes: expect.objectContaining({
          "exception.message":
            "The openai provider could not complete the request",
          "exception.cause": "openai/gpt: request_failed",
        }),
      }),
    ]);
  });

  test("logs an unreadable answer by its error type, without the answer", async () => {
    const { classification, logger } = classify(() =>
      Promise.resolve("Lunch is food, obviously"),
    );

    await expect(classification).rejects.toBeInstanceOf(ValidationException);
    expect(logger.events).toEqual([
      {
        name: "transaction.classification.failed",
        severity: LogSeverity.Warn,
        message: "Transaction classification failed",
        attributes: { "exception.type": "SyntaxError" },
      },
    ]);
  });

  test("gives up on a provider that never answers", async () => {
    const deadline = new AbortController();
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(deadline.signal);
    try {
      const { classification } = classify(
        (signal) =>
          new Promise((_resolve, reject) => {
            signal?.addEventListener("abort", () =>
              reject(new ValidationException("The provider did not answer")),
            );
          }),
      );
      deadline.abort();
      await expect(classification).rejects.toThrow(
        "Could not determine classification or bank account.",
      );
    } finally {
      timeout.mockRestore();
    }
  });
});
