const TASK_ITEM_PATTERN = /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\])/;

export function toggleMarkdownChecklistItem(
  markdown: string,
  targetIndex: number,
): string {
  if (targetIndex < 0) return markdown;
  const lines = markdown.split("\n");
  let isInsideFence = false;
  let currentIndex = 0;
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex];
    if (/^\s*(?:```|~~~)/.test(line)) {
      isInsideFence = !isInsideFence;
      continue;
    }
    if (isInsideFence) continue;
    const match = TASK_ITEM_PATTERN.exec(line);
    if (!match) continue;
    if (currentIndex === targetIndex) {
      const nextMark = match[2] === " " ? "x" : " ";
      lines[lineIndex] = line.replace(TASK_ITEM_PATTERN, `$1${nextMark}$3`);
      return lines.join("\n");
    }
    currentIndex += 1;
  }
  return markdown;
}
