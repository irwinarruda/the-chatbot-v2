import type {
  ChatProgress,
  ChatProgressRound,
  ChatProgressTool,
} from "~/modules/chat/client/app/entities/ChatProgress";
import type { ChatResponseProgressEventDTO } from "~/modules/chat/contracts/http/chat";
import { ToolResultStatus } from "~/modules/chat/domain/tool-result-status";

export function reduceChatProgress(
  current: ChatProgress | undefined,
  events: ChatResponseProgressEventDTO[],
): ChatProgress {
  const rounds =
    current?.rounds.map((round) => ({
      ...round,
      reasoning: round.reasoning.map((item) => ({ ...item })),
      tools: round.tools.map((tool) => ({ ...tool })),
    })) ?? [];
  for (const event of events) {
    let round = rounds.find((candidate) => candidate.round === event.round);
    if (!round) {
      round = { round: event.round, reasoning: [], tools: [] };
      rounds.push(round);
    }
    if (event.type === "reasoningDelta") {
      reduceReasoningDelta(round, event);
    } else if (event.type === "toolCall") {
      reduceToolCall(round, event);
    } else {
      reduceToolResult(round, event);
    }
  }
  return { rounds };
}

function reduceReasoningDelta(
  round: ChatProgressRound,
  event: Extract<ChatResponseProgressEventDTO, { type: "reasoningDelta" }>,
) {
  const reasoning = round.reasoning.find(
    (candidate) => candidate.contentIndex === event.contentIndex,
  );
  if (reasoning) {
    reasoning.text += event.delta;
    return;
  }
  round.reasoning.push({
    contentIndex: event.contentIndex,
    text: event.delta,
  });
}

function reduceToolCall(
  round: ChatProgressRound,
  event: Extract<ChatResponseProgressEventDTO, { type: "toolCall" }>,
) {
  const tool = findOrAddTool(round, event);
  tool.name = event.name;
  tool.contentIndex = event.contentIndex;
  tool.arguments = event.arguments;
}

function reduceToolResult(
  round: ChatProgressRound,
  event: Extract<ChatResponseProgressEventDTO, { type: "toolResult" }>,
) {
  const tool = findOrAddTool(round, event);
  tool.name = event.name;
  if (event.outcome.status === ToolResultStatus.Succeeded) {
    tool.outcome = {
      status: ToolResultStatus.Succeeded,
      data: event.outcome.data,
    };
    return;
  }
  tool.outcome = event.outcome;
}

function findOrAddTool(
  round: ChatProgressRound,
  { callId, name }: Pick<ChatProgressTool, "callId" | "name">,
): ChatProgressTool {
  const existing = round.tools.find((tool) => tool.callId === callId);
  if (existing) return existing;
  const tool = { callId, name };
  round.tools.push(tool);
  return tool;
}
