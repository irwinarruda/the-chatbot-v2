import { MessageLocale } from "~/modules/chat/domain/message-locale";
import { messagesDir } from "~/server/shared/config/paths";
import { ChatTemplateLoader } from "./chat-template-loader";

export const MessageTemplate = {
  SignedIn: "signed-in-message",
  ThankYou: "thank-you-message",
  ProcessingAudio: "processing-audio-message",
  ToolRoundsExceeded: "tool-rounds-exceeded-message",
  UnexpectedError: "unexpected-error-message",
  ReplyFailedAfterWrite: "reply-failed-after-write-message",
  EffortStatus: "effort-status-message",
  EffortInvalid: "effort-invalid-message",
  EffortUpdated: "effort-updated-message",
  ModelStatus: "model-status-message",
  ModelInvalid: "model-invalid-message",
  ModelUpdated: "model-updated-message",
  CompactCompleted: "compact-completed-message",
  CompactUnavailable: "compact-unavailable-message",
} as const;
export type MessageTemplate = ValueOf<typeof MessageTemplate>;

export type MessageParams = {
  loginUrl?: string;
  reasoningEffort?: string;
  requestedReasoningEffort?: string;
  supportedReasoningEfforts?: string;
  activeModelId?: string;
  availableModelIds?: string;
  requestedModelId?: string;
  effortResetNote?: string;
};

const templates = new ChatTemplateLoader(
  messagesDir(),
  "Message template file",
);

export function getMessage(
  template: MessageTemplate,
  data?: MessageParams,
  locale: MessageLocale = MessageLocale.PtBr,
): string {
  const parameters = {
    LoginUrl: data?.loginUrl,
    ReasoningEffort: data?.reasoningEffort,
    RequestedReasoningEffort: data?.requestedReasoningEffort,
    SupportedReasoningEfforts: data?.supportedReasoningEfforts,
    ActiveModelId: data?.activeModelId,
    AvailableModelIds: data?.availableModelIds,
    RequestedModelId: data?.requestedModelId,
    EffortResetNote: data?.effortResetNote,
  };
  const portugueseFile = `${template}.pt-BR.txt`;
  if (locale === MessageLocale.PtBr) {
    return templates.load(portugueseFile, parameters);
  }
  try {
    return templates.load(`${template}.en.txt`, parameters);
  } catch {
    return templates.load(portugueseFile, parameters);
  }
}
