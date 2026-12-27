import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { BehaviorGuards } from "~/infra/quality-gates/guards";

const root = path.resolve(import.meta.dirname, "..", "..", "..");

function readTitles(file: string) {
  const source = readFileSync(path.join(root, file), "utf8");
  return [...source.matchAll(/^\s*(?:test\(|\)?\(|\]\)\()?"(.+)",/gm)]
    .concat([...source.matchAll(/\]\)\("(.+?)",/g)])
    .map(([, title]) => title);
}

function describesTest(pattern: string, title: string) {
  const parts = pattern
    .split(/%[sdi]|\$[\w.]+/)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`^${parts.join(".+")}$`).test(title);
}

describe("behavior guard list", () => {
  test.each(Object.entries(BehaviorGuards))(
    "%s names tests that exist",
    (_id, { file, tests }) => {
      expect(existsSync(path.join(root, file))).toBe(true);
      const titles = readTitles(file);
      expect(
        tests.filter(
          (title) => !titles.some((pattern) => describesTest(pattern, title)),
        ),
      ).toEqual([]);
    },
  );
});
