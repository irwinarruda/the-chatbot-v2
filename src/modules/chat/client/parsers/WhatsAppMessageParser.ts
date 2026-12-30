const InlineType = {
  Text: "text",
  Bold: "bold",
  Italic: "italic",
  Strikethrough: "strikethrough",
  InlineCode: "inlineCode",
  Monospace: "monospace",
} as const;
type InlineType = ValueOf<typeof InlineType>;

type InlineCodeType =
  typeof InlineType.InlineCode | typeof InlineType.Monospace;

export type WhatsAppInlineNode =
  | { type: typeof InlineType.Text; value: string }
  | {
      type: Exclude<InlineType, typeof InlineType.Text | InlineCodeType>;
      children: WhatsAppInlineNode[];
    }
  | { type: InlineCodeType; value: string };

export type WhatsAppBlockNode =
  | { type: "paragraph"; lines: WhatsAppInlineNode[][] }
  | { type: "bulletList"; items: WhatsAppInlineNode[][] }
  | { type: "orderedList"; start: number; items: WhatsAppInlineNode[][] }
  | { type: "quote"; lines: WhatsAppInlineNode[][] };

type WhatsAppWrappedInlineType = Exclude<InlineType, typeof InlineType.Text>;

export function parseWhatsAppMessage(text: string): {
  blocks: WhatsAppBlockNode[];
} {
  const normalized = stripAssistantEnvelope(text)
    .replace(/\r\n?/g, "\n")
    .trim();
  if (!normalized) {
    return { blocks: [] };
  }

  const lines = normalized.split("\n");
  const blocks: WhatsAppBlockNode[] = [];

  let index = 0;
  while (index < lines.length) {
    while (index < lines.length && lines[index].trim() === "") {
      index += 1;
    }

    if (index >= lines.length) {
      break;
    }

    const bulletMatch = matchBulletLine(lines[index]);
    if (bulletMatch) {
      const items: WhatsAppInlineNode[][] = [];
      while (index < lines.length) {
        const match = matchBulletLine(lines[index]);
        if (!match) break;
        items.push(parseInline(match));
        index += 1;
      }
      blocks.push({ type: "bulletList", items });
      continue;
    }

    const orderedMatch = matchOrderedLine(lines[index]);
    if (orderedMatch) {
      const items: WhatsAppInlineNode[][] = [];
      const start = Number.parseInt(orderedMatch.order, 10);
      while (index < lines.length) {
        const match = matchOrderedLine(lines[index]);
        if (!match) break;
        items.push(parseInline(match.content));
        index += 1;
      }
      blocks.push({ type: "orderedList", start, items });
      continue;
    }

    const quoteMatch = matchQuoteLine(lines[index]);
    if (quoteMatch !== undefined) {
      const quoteLines: WhatsAppInlineNode[][] = [];
      while (index < lines.length) {
        const match = matchQuoteLine(lines[index]);
        if (match === undefined) break;
        quoteLines.push(parseInline(match));
        index += 1;
      }
      blocks.push({ type: "quote", lines: quoteLines });
      continue;
    }

    const paragraphLines: WhatsAppInlineNode[][] = [];
    while (index < lines.length) {
      const line = lines[index];
      if (line.trim() === "") break;
      if (matchBulletLine(line)) break;
      if (matchOrderedLine(line)) break;
      if (matchQuoteLine(line) !== undefined) break;
      paragraphLines.push(parseInline(line));
      index += 1;
    }
    blocks.push({ type: "paragraph", lines: paragraphLines });
  }

  return { blocks };
}

function stripAssistantEnvelope(text: string): string {
  const buttonMatch = text.match(/^\s*\[Button\]\[[^\]]*\](?<body>[\s\S]*)$/i);
  if (buttonMatch?.groups?.body !== undefined) {
    return buttonMatch.groups.body.trim();
  }

  const textMatch = text.match(/^\s*\[Text\](?<body>[\s\S]*)$/i);
  if (textMatch?.groups?.body !== undefined) {
    return textMatch.groups.body.trim();
  }

  return text;
}

function matchBulletLine(line: string): string | undefined {
  const match = line.match(/^\s*[-*]\s+(?<content>.+)$/);
  return match?.groups?.content?.trim() ?? undefined;
}

function matchOrderedLine(
  line: string,
): { order: string; content: string } | undefined {
  const match = line.match(/^\s*(?<order>\d+)\.\s+(?<content>.+)$/);
  if (!match?.groups?.order || !match.groups.content) {
    return undefined;
  }
  return {
    order: match.groups.order,
    content: match.groups.content.trim(),
  };
}

function matchQuoteLine(line: string): string | undefined {
  const match = line.match(/^\s*>\s?(?<content>.*)$/);
  if (!match) {
    return undefined;
  }
  return match.groups?.content ?? "";
}

function parseInline(text: string): WhatsAppInlineNode[] {
  return compactTextNodes(parseInlineSegment(text));
}

function parseInlineSegment(text: string): WhatsAppInlineNode[] {
  const nodes: WhatsAppInlineNode[] = [];
  let cursor = 0;
  let buffer = "";

  while (cursor < text.length) {
    const token = readInlineToken(text, cursor);
    if (!token) {
      buffer += text[cursor];
      cursor += 1;
      continue;
    }

    if (buffer) {
      nodes.push({ type: InlineType.Text, value: buffer });
      buffer = "";
    }

    if (
      token.type === InlineType.InlineCode ||
      token.type === InlineType.Monospace
    ) {
      nodes.push({ type: token.type, value: token.content });
    } else {
      nodes.push({
        type: token.type,
        children: parseInlineSegment(token.content),
      });
    }
    cursor = token.nextIndex;
  }

  if (buffer) {
    nodes.push({ type: InlineType.Text, value: buffer });
  }

  return nodes;
}

function readInlineToken(
  text: string,
  start: number,
):
  | {
      type: WhatsAppWrappedInlineType;
      content: string;
      nextIndex: number;
    }
  | undefined {
  const markerParsers = [
    { marker: "```", type: InlineType.Monospace },
    { marker: "`", type: InlineType.InlineCode },
    { marker: "*", type: InlineType.Bold },
    { marker: "_", type: InlineType.Italic },
    { marker: "~", type: InlineType.Strikethrough },
  ];

  for (const parser of markerParsers) {
    if (!text.startsWith(parser.marker, start)) {
      continue;
    }

    const end = text.indexOf(parser.marker, start + parser.marker.length);
    if (end === -1) {
      return undefined;
    }

    const content = text.slice(start + parser.marker.length, end);
    if (!isValidWrappedContent(content)) {
      return undefined;
    }

    return {
      type: parser.type,
      content,
      nextIndex: end + parser.marker.length,
    };
  }

  return undefined;
}

function isValidWrappedContent(content: string): boolean {
  return content.trim().length > 0 && !/^\s|\s$/.test(content);
}

function compactTextNodes(nodes: WhatsAppInlineNode[]): WhatsAppInlineNode[] {
  const compacted: WhatsAppInlineNode[] = [];

  for (const node of nodes) {
    const previous = compacted[compacted.length - 1];
    if (node.type === InlineType.Text && previous?.type === InlineType.Text) {
      previous.value += node.value;
      continue;
    }
    compacted.push(node);
  }

  return compacted;
}
