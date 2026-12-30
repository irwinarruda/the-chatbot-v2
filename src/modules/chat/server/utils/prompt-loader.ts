import { promptsDir } from "~/server/shared/config/paths";
import { ChatTemplateLoader } from "./chat-template-loader";

export const PromptLocale = {
  En: "En",
  PtBr: "PtBr",
} as const;
export type PromptLocale = ValueOf<typeof PromptLocale>;

export type AiChatGatewayParams = {
  channelAddress: string;
};

const templates = new ChatTemplateLoader(promptsDir(), "Prompt file");

function localeToFileSuffix(locale: PromptLocale): string {
  switch (locale) {
    case PromptLocale.En:
      return ".en.md";
    case PromptLocale.PtBr:
      return ".pt-BR.md";
    default:
      return ".en.md";
  }
}

export function getAiChatGatewayPrompt(
  locale: PromptLocale,
  data: AiChatGatewayParams,
): string {
  const fileBase = `ai-chat-gateway${localeToFileSuffix(locale)}`;
  const dict: Record<string, string> = {
    PhoneNumber: data.channelAddress,
    ChannelAddress: data.channelAddress,
  };
  return templates.load(fileBase, dict);
}

export function getTransactionClassificationPrompt(
  locale: PromptLocale,
): string {
  const fileBase = `transaction-classification${localeToFileSuffix(locale)}`;
  return templates.load(fileBase);
}

export function getTransferClassificationPrompt(locale: PromptLocale): string {
  const fileBase = `transfer-classification${localeToFileSuffix(locale)}`;
  return templates.load(fileBase);
}

export function getConversationMemoryPrompt(
  locale: PromptLocale,
  memoryData: string,
): string {
  const fileBase = `conversation-memory${localeToFileSuffix(locale)}`;
  return templates.load(fileBase, { MemoryData: memoryData });
}

export function getSummarizationPrompt(
  locale: PromptLocale,
  existingSummary: string | undefined,
): string {
  const fileBase = `summarization${localeToFileSuffix(locale)}`;
  const dict: Record<string, string> = {
    ExistingSummary: existingSummary ?? "",
  };
  return templates.load(fileBase, dict);
}
