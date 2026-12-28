import type { ToolResultOutcome } from "~/modules/chat/domain/message";

export interface ChatProgressReasoning {
  contentIndex: number;
  text: string;
}

export interface ChatProgressTool {
  contentIndex?: number;
  callId: string;
  name: string;
  arguments?: unknown;
  outcome?: ToolResultOutcome;
}

export interface ChatProgressRound {
  round: number;
  reasoning: ChatProgressReasoning[];
  tools: ChatProgressTool[];
}

export interface ChatProgress {
  rounds: ChatProgressRound[];
}
