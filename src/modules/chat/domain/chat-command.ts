export const ChatCommandName = {
  Effort: "effort",
  Model: "model",
  Compact: "compact",
} as const;
export type ChatCommandName = ValueOf<typeof ChatCommandName>;

export interface ParsedChatCommand {
  raw: string;
  name: ChatCommandName;
  arguments: Record<string, string>;
}

export function parseChatCommand(text: string): ParsedChatCommand | undefined {
  const raw = text.trim();
  const effortMatch = /^\/effort(?:\s+(\S+))?\s*$/i.exec(raw);
  if (effortMatch) {
    const level = effortMatch[1]?.toLowerCase();
    return {
      raw,
      name: ChatCommandName.Effort,
      arguments: level ? { level } : {},
    };
  }
  if (/^\/compact\s*$/i.test(raw)) {
    return { raw, name: ChatCommandName.Compact, arguments: {} };
  }
  const modelMatch = /^\/model(?:\s+([\s\S]*))?$/i.exec(raw);
  if (!modelMatch) return undefined;
  const model = modelMatch[1]?.trim();
  return {
    raw,
    name: ChatCommandName.Model,
    arguments: model ? { model } : {},
  };
}
