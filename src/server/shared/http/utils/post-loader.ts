import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Marked, Renderer } from "marked";
import { Paths } from "~/server/shared/config/paths";
import { NotFoundException } from "~/server/shared/errors/application-errors";
import type { PrefsDTO } from "~/shared/contracts/http/prefs";

type Locale = PrefsDTO["locale"];

export class PostLoader {
  private static cache = new Map<string, string>();
  private static marked = new Marked({
    renderer: PostLoader.createRenderer(),
  });

  private static createRenderer(): Renderer {
    const renderer = new Renderer();
    renderer.link = ({ href, text }) => {
      return `<a href="${href}" target="_blank" rel="noreferrer">${text}</a>`;
    };
    return renderer;
  }

  static getPost(name: string, locale: Locale): string {
    const fileName = `${name}.${locale}.md`;
    const cached = PostLoader.cache.get(fileName);
    if (cached) return cached;

    const filePath = join(Paths.postsDir(), fileName);
    if (!existsSync(filePath)) {
      throw new NotFoundException(`Post file not found: ${filePath}`);
    }
    const markdown = readFileSync(filePath, "utf-8");
    const html = PostLoader.marked.parse(markdown) as string;
    PostLoader.cache.set(fileName, html);
    return html;
  }
}
