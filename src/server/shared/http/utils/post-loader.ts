import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Marked, Renderer } from "marked";
import { postsDir } from "~/server/shared/config/paths";
import { NotFoundException } from "~/server/shared/errors/application-errors";
import type { PrefsDTO } from "~/shared/contracts/http/prefs";

type Locale = PrefsDTO["locale"];

const cache = new Map<string, string>();
const marked = new Marked({
  renderer: createRenderer(),
});

function createRenderer(): Renderer {
  const renderer = new Renderer();
  renderer.link = ({ href, text }) => {
    return `<a href="${href}" target="_blank" rel="noreferrer">${text}</a>`;
  };
  return renderer;
}

export function getPost(name: string, locale: Locale): string {
  const fileName = `${name}.${locale}.md`;
  const cached = cache.get(fileName);
  if (cached) return cached;

  const filePath = join(postsDir(), fileName);
  if (!existsSync(filePath)) {
    throw new NotFoundException(`Post file not found: ${filePath}`);
  }
  const markdown = readFileSync(filePath, "utf-8");
  const html = marked.parse(markdown) as string;
  cache.set(fileName, html);
  return html;
}
