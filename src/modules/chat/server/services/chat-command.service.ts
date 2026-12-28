import type { AiModelSelectionDTO } from "~/modules/chat/domain/ai-chat";
import type { Chat } from "~/modules/chat/domain/chat";
import { ChatCommandName } from "~/modules/chat/domain/chat-command";
import type { Message } from "~/modules/chat/domain/message";
import { MessageAudience } from "~/modules/chat/domain/message-audience";
import { MessageContentType } from "~/modules/chat/domain/message-content-type";
import { MessageLocale } from "~/modules/chat/domain/message-locale";
import type { SendMessageRecipientDTO } from "~/modules/chat/domain/messaging";
import {
  isReasoningEffort,
  type ReasoningEffort,
} from "~/modules/chat/domain/reasoning-effort";
import type { ChatRepository } from "~/modules/chat/server/repositories/chat.repository";
import type { AiModelService } from "~/modules/chat/server/services/ai-model.service";
import type { ChatContextService } from "~/modules/chat/server/services/chat-context.service";
import type { ChatDeliveryService } from "~/modules/chat/server/services/chat-delivery.service";
import {
  MessageLoader,
  MessageTemplate,
} from "~/modules/chat/server/utils/message-loader";
import type { DatabaseGateway } from "~/server/shared/database/database";
import {
  assertValid,
  ValidationException,
} from "~/shared/domain/domain-errors";

interface CommandTurn {
  chat: Chat;
  idUser: string;
  turnId: string;
  recipient: SendMessageRecipientDTO;
  locale: MessageLocale;
}

interface CommandChanges {
  selectedModel?: AiModelSelectionDTO;
  previousReasoningEffort?: ReasoningEffort;
}

export class ChatCommandService {
  constructor(
    private readonly database: DatabaseGateway,
    private readonly chats: ChatRepository,
    private readonly delivery: ChatDeliveryService,
    private readonly context: ChatContextService,
    private readonly aiModels: AiModelService,
  ) {}

  async run(
    chat: Chat,
    sourceMessage: Message,
    recipient: SendMessageRecipientDTO,
    locale: MessageLocale,
  ): Promise<void> {
    const { content, turnId } = sourceMessage;
    const { idUser } = chat;
    assertValid(
      content.type === MessageContentType.Command && idUser,
      "Unsupported chat command",
    );
    const turn: CommandTurn = { chat, idUser, turnId, recipient, locale };
    switch (content.name) {
      case ChatCommandName.Model:
        return this.runModelCommand(turn, content.arguments.model);
      case ChatCommandName.Compact:
        return this.runCompactCommand(turn);
      case ChatCommandName.Effort:
        return this.runEffortCommand(turn, content.arguments.level);
      default:
        throw new ValidationException("Unsupported chat command");
    }
  }

  private async runEffortCommand(
    turn: CommandTurn,
    requested: string | undefined,
  ): Promise<void> {
    const { chat, idUser, locale } = turn;
    const model = await this.aiModels.getForUser(idUser);
    const supported = this.aiModels.getSupportedReasoningEfforts(model);
    const supportedReasoningEfforts = supported.join(", ");
    if (requested === undefined) {
      const status = MessageLoader.getMessage(
        MessageTemplate.EffortStatus,
        { reasoningEffort: chat.reasoningEffort, supportedReasoningEfforts },
        locale,
      );
      return this.reply(turn, status);
    }
    if (!isReasoningEffort(requested) || !supported.includes(requested)) {
      const refusal = MessageLoader.getMessage(
        MessageTemplate.EffortInvalid,
        {
          requestedReasoningEffort: requested,
          supportedReasoningEfforts,
        },
        locale,
      );
      return this.reply(turn, refusal);
    }
    const previousReasoningEffort = chat.reasoningEffort;
    chat.setReasoningEffort(requested);
    const confirmation = MessageLoader.getMessage(
      MessageTemplate.EffortUpdated,
      { reasoningEffort: requested },
      locale,
    );
    await this.reply(turn, confirmation, { previousReasoningEffort });
  }

  private async runCompactCommand(turn: CommandTurn): Promise<void> {
    const { chat, idUser, turnId, recipient, locale } = turn;
    const model = await this.aiModels.getForUser(idUser);
    const isCompacted = await this.context.compactAll(
      chat,
      idUser,
      recipient.toAddress,
      model,
    );
    let template: MessageTemplate = MessageTemplate.CompactUnavailable;
    if (isCompacted) template = MessageTemplate.CompactCompleted;
    const responseText = MessageLoader.getMessage(template, undefined, locale);
    await this.delivery.sendTextMessage(recipient, responseText, chat, {
      turnId,
      audience: MessageAudience.Channel,
    });
  }

  private async runModelCommand(
    turn: CommandTurn,
    requestedModelId: string | undefined,
  ): Promise<void> {
    const { chat, idUser, locale } = turn;
    const activeModel = await this.aiModels.getForUser(idUser);
    const availableModels = await this.aiModels.getAvailableForUser(idUser);
    let availableModelIds = [
      ...new Set(availableModels.map((model) => model.model)),
    ].join(", ");
    if (!availableModelIds) {
      availableModelIds = "nenhum";
      if (locale === MessageLocale.En) availableModelIds = "none";
    }
    if (requestedModelId === undefined) {
      const status = MessageLoader.getMessage(
        MessageTemplate.ModelStatus,
        { activeModelId: activeModel.model, availableModelIds },
        locale,
      );
      return this.reply(turn, status);
    }
    const candidates = availableModels.filter(
      (model) => model.model === requestedModelId,
    );
    if (candidates.length !== 1) {
      const refusal = MessageLoader.getMessage(
        MessageTemplate.ModelInvalid,
        {
          activeModelId: activeModel.model,
          availableModelIds,
          requestedModelId,
        },
        locale,
      );
      return this.reply(turn, refusal);
    }
    const [selectedModel] = candidates;
    let previousReasoningEffort: ReasoningEffort | undefined;
    let effortResetNote = "";
    const supported = this.aiModels.getSupportedReasoningEfforts(selectedModel);
    if (!supported.includes(chat.reasoningEffort)) {
      const [fallbackEffort] = supported;
      assertValid(
        fallbackEffort,
        `Model ${selectedModel.model} has no supported reasoning effort`,
      );
      previousReasoningEffort = chat.reasoningEffort;
      chat.setReasoningEffort(fallbackEffort);
      effortResetNote = `O nível de raciocínio foi redefinido para ${fallbackEffort} para este modelo.`;
      if (locale === MessageLocale.En) {
        effortResetNote = `Reasoning effort was reset to ${fallbackEffort} for this model.`;
      }
    }
    const confirmation = MessageLoader.getMessage(
      MessageTemplate.ModelUpdated,
      { activeModelId: selectedModel.model, effortResetNote },
      locale,
    );
    await this.reply(turn, confirmation, {
      selectedModel,
      previousReasoningEffort,
    });
  }

  private async reply(
    turn: CommandTurn,
    text: string,
    { selectedModel, previousReasoningEffort }: CommandChanges = {},
  ): Promise<void> {
    const { chat, idUser, turnId, recipient } = turn;
    const message = chat.addAssistantTextMessage(text, {
      turnId,
      audience: MessageAudience.Channel,
    });
    try {
      await this.database.transaction(async (sql) => {
        if (selectedModel) {
          await this.aiModels.saveForUser(idUser, selectedModel, sql);
        }
        if (previousReasoningEffort) await this.chats.save(chat, sql);
        await this.chats.createMessage(message, sql);
      });
    } catch (error) {
      chat.messages.pop();
      if (previousReasoningEffort) {
        chat.setReasoningEffort(previousReasoningEffort);
      }
      throw error;
    }
    await this.delivery.sendPersisted(recipient, text);
  }
}
