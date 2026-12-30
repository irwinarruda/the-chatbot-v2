export const MaxWhatsAppChunkSize = 4096;

function findLastSentenceEnd(text: string): number {
  for (let i = text.length - 1; i >= 0; i--) {
    if (text[i] === "." || text[i] === "!" || text[i] === "?") {
      if (i + 1 < text.length && /\s/.test(text[i + 1] ?? "")) {
        return i + 2;
      }
    }
  }
  return -1;
}

function findSplitIndex(text: string): number {
  const searchRegion = text.slice(0, MaxWhatsAppChunkSize);

  const paragraphBreak = searchRegion.lastIndexOf("\n\n");
  if (paragraphBreak > MaxWhatsAppChunkSize / 4) {
    return paragraphBreak + 2;
  }

  const lineBreak = searchRegion.lastIndexOf("\n");
  if (lineBreak > MaxWhatsAppChunkSize / 4) {
    return lineBreak + 1;
  }

  const sentenceEnd = findLastSentenceEnd(searchRegion);
  if (sentenceEnd > MaxWhatsAppChunkSize / 4) {
    return sentenceEnd;
  }

  const space = searchRegion.lastIndexOf(" ");
  if (space > MaxWhatsAppChunkSize / 4) {
    return space + 1;
  }

  return MaxWhatsAppChunkSize;
}

export function chunkWhatsAppText(text: string): string[] {
  if (!text || text.length <= MaxWhatsAppChunkSize) {
    return [text];
  }

  const chunks: string[] = [];
  let remaining = text;
  while (remaining.length > MaxWhatsAppChunkSize) {
    const splitIndex = findSplitIndex(remaining);
    chunks.push(remaining.slice(0, splitIndex).trimEnd());
    remaining = remaining.slice(splitIndex).trimStart();
  }

  if (remaining.length > 0) {
    chunks.push(remaining);
  }
  return chunks;
}
