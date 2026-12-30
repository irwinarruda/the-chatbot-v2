import { ZodError, z } from "zod";
import type { CashFlowTransactionType } from "~/modules/cash-flow/domain/cash-flow-transaction-type";
import type { AiModelSelectionDTO } from "~/modules/chat/domain/ai-chat";
import type { AiChatGateway } from "~/modules/chat/server/gateways/ai-chat";
import {
  getTransactionClassificationPrompt,
  getTransferClassificationPrompt,
  PromptLocale,
} from "~/modules/chat/server/utils/prompt-loader";
import { AppError } from "~/server/shared/errors/application-errors";
import { toExceptionAttributes } from "~/server/shared/errors/exception-attributes";
import {
  type LoggerGateway,
  LogSeverity,
} from "~/server/shared/gateways/logger";
import { ValidationException } from "~/shared/domain/domain-errors";

const classificationTimeoutMs = 60_000;

export class TransactionClassifierService {
  constructor(
    private readonly aiChat: AiChatGateway,
    private readonly logger: LoggerGateway,
  ) {}

  async classifyTransaction(
    type: CashFlowTransactionType,
    userMessage: string,
    value: number,
    categories: string[],
    bankAccounts: string[],
    idUser: string,
    model?: AiModelSelectionDTO,
  ) {
    const schema = z
      .object({
        category: z
          .string()
          .refine((category) => categories.includes(category)),
        bank_account: z
          .string()
          .refine((account) => bankAccounts.includes(account)),
        description: z.string().trim().min(1),
      })
      .strict();
    return this.generateClassification(
      getTransactionClassificationPrompt(PromptLocale.PtBr),
      JSON.stringify({
        type,
        description: userMessage,
        value,
        categories,
        bankAccounts,
      }),
      schema,
      "Could not determine classification or bank account.",
      idUser,
      model ?? this.aiChat.getDefaultModel(),
    );
  }

  async classifyTransfer(
    userMessage: string,
    value: number,
    bankAccounts: string[],
    idUser: string,
    model?: AiModelSelectionDTO,
  ) {
    const schema = z
      .object({
        from: z.string().refine((account) => bankAccounts.includes(account)),
        to: z.string().refine((account) => bankAccounts.includes(account)),
        description: z.string().trim().min(1),
      })
      .strict()
      .refine((classification) => classification.from !== classification.to, {
        message: "Source and destination bank accounts must differ",
      });
    return this.generateClassification(
      getTransferClassificationPrompt(PromptLocale.PtBr),
      JSON.stringify({
        type: "Transfer",
        description: userMessage,
        value,
        bankAccounts,
      }),
      schema,
      "Could not determine transfer classification.",
      idUser,
      model ?? this.aiChat.getDefaultModel(),
    );
  }

  private async generateClassification<T>(
    prompt: string,
    payload: string,
    schema: z.ZodType<T>,
    failureMessage: string,
    idUser: string,
    model: AiModelSelectionDTO,
  ): Promise<T> {
    const signal = AbortSignal.timeout(classificationTimeoutMs);
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await this.aiChat.generateText(
          idUser,
          model,
          prompt,
          payload,
          signal,
        );
        const json = response
          .replace(/^\s*```(?:json)?\s*/i, "")
          .replace(/\s*```\s*$/, "");
        return schema.parse(JSON.parse(json));
      } catch (ex) {
        const status =
          ex && typeof ex === "object" && "status" in ex
            ? Number(ex.status)
            : undefined;
        const isUnreadableAnswer =
          ex instanceof SyntaxError || ex instanceof ZodError;
        const isRetryable =
          isUnreadableAnswer ||
          status === 429 ||
          (status !== undefined && status >= 500) ||
          (ex instanceof AppError && ex.statusCode >= 500);
        if (!isRetryable || attempt === 2) {
          this.logger.emit({
            name: "transaction.classification.failed",
            severity: LogSeverity.Warn,
            message: "Transaction classification failed",
            attributes: isUnreadableAnswer
              ? { "exception.type": ex.name }
              : toExceptionAttributes(ex),
          });
          throw new ValidationException(failureMessage);
        }
      }
    }
    throw new ValidationException(failureMessage);
  }
}
