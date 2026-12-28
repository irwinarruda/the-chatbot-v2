import type {
  AiChatContextMessageDTO,
  AiCompletionProgressDTO,
  AiCompletionRequestDTO,
  AiCompletionResponseDTO,
  AiInputEstimateRequestDTO,
  AiModelSelectionDTO,
  AiSummaryCandidateDTO,
} from "~/modules/chat/domain/ai-chat";
import type { ConversationSummary } from "~/modules/chat/domain/conversation-summary";
import type { ReasoningEffort } from "~/modules/chat/domain/reasoning-effort";

export interface AiChatGateway {
  getDefaultModel(): AiModelSelectionDTO;
  getAvailableModels(idUser: string): Promise<AiModelSelectionDTO[]>;
  getContextWindowTokens(model: AiModelSelectionDTO): number;
  getMaxOutputTokens(model: AiModelSelectionDTO): number;
  getSupportedReasoningEfforts(model: AiModelSelectionDTO): ReasoningEffort[];
  complete(
    request: AiCompletionRequestDTO,
    onProgress?: (progress: AiCompletionProgressDTO) => void,
    signal?: AbortSignal,
  ): Promise<AiCompletionResponseDTO>;
  estimateInputTokens(request: AiInputEstimateRequestDTO): number;
  generateText(
    idUser: string,
    model: AiModelSelectionDTO,
    systemPrompt: string,
    userText: string,
    signal?: AbortSignal,
  ): Promise<string>;
  generateSummary(
    idUser: string,
    model: AiModelSelectionDTO,
    messages: AiChatContextMessageDTO[],
    existingSummary?: ConversationSummary,
    signal?: AbortSignal,
  ): Promise<AiSummaryCandidateDTO>;
}
