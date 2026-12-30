import type { ToolResultOutcome } from "~/modules/chat/domain/message";

export type ChatProgressReasoning = {
  contentIndex: number;
  text: string;
};

export type ChatProgressTool = {
  contentIndex?: number;
  callId: string;
  name: string;
  arguments?: unknown;
  outcome?: ToolResultOutcome;
};

export type ChatProgressRound = {
  round: number;
  reasoning: ChatProgressReasoning[];
  tools: ChatProgressTool[];
};

export type ChatProgress = {
  rounds: ChatProgressRound[];
};
