import type {
  AiModelConfigurationDTO,
  AiModelSelectionDTO,
} from "~/modules/chat/domain/ai-chat";
import type { ReasoningEffort } from "~/modules/chat/domain/reasoning-effort";
import type { AiChatGateway } from "~/modules/chat/server/gateways/ai-chat";
import type { AiModelPreferenceRepository } from "~/modules/chat/server/repositories/ai-model-preference.repository";
import type { DatabaseGatewaySql } from "~/server/shared/database/database";
import { ValidationException } from "~/shared/domain/domain-errors";

export class AiModelService {
  constructor(
    private readonly preferences: AiModelPreferenceRepository,
    private readonly aiChat: AiChatGateway,
  ) {}

  async getForUser(idUser: string): Promise<AiModelSelectionDTO> {
    const preference = await this.preferences.getForUser(idUser);
    const defaultModel = this.aiChat.getDefaultModel();
    if (!preference) return defaultModel;
    const preferredModel = {
      provider: preference.providerId,
      model: preference.modelId,
    };
    const availableModels = await this.getAvailableForUser(idUser);
    const availablePreference = availableModels.find((candidate) =>
      isSameModel(candidate, preferredModel),
    );
    if (availablePreference) return availablePreference;
    const availableDefault = availableModels.find((candidate) =>
      isSameModel(candidate, defaultModel),
    );
    if (availableDefault) return availableDefault;
    const firstAvailable = availableModels[0];
    if (firstAvailable) return firstAvailable;
    return defaultModel;
  }

  getAvailableForUser(idUser: string): Promise<AiModelSelectionDTO[]> {
    return this.aiChat.getAvailableModels(idUser);
  }

  getSupportedReasoningEfforts(model: AiModelSelectionDTO): ReasoningEffort[] {
    return this.aiChat.getSupportedReasoningEfforts(model);
  }

  async getModelConfiguration(
    idUser?: string,
  ): Promise<AiModelConfigurationDTO> {
    let currentModel: AiModelSelectionDTO;
    let availableModels: AiModelSelectionDTO[];
    if (idUser) {
      currentModel = await this.getForUser(idUser);
      availableModels = await this.getAvailableForUser(idUser);
    } else {
      currentModel = this.aiChat.getDefaultModel();
      availableModels = [currentModel];
    }
    return {
      currentModel,
      availableModels,
      supportedReasoningEfforts:
        this.getSupportedReasoningEfforts(currentModel),
    };
  }

  async saveForUser(
    idUser: string,
    selection: AiModelSelectionDTO,
    sql?: DatabaseGatewaySql,
  ): Promise<void> {
    const availableModels = await this.getAvailableForUser(idUser);
    if (!availableModels.some((model) => isSameModel(model, selection))) {
      throw new ValidationException(
        `Model ${selection.provider}/${selection.model} is not configured`,
      );
    }
    await this.preferences.save(
      {
        idUser,
        providerId: selection.provider,
        modelId: selection.model,
      },
      sql,
    );
  }

  async generateText(
    idUser: string,
    systemPrompt: string,
    userText: string,
  ): Promise<string> {
    const model = await this.getForUser(idUser);
    return this.aiChat.generateText(idUser, model, systemPrompt, userText);
  }
}

function isSameModel(
  left: AiModelSelectionDTO,
  right: AiModelSelectionDTO,
): boolean {
  return left.provider === right.provider && left.model === right.model;
}
