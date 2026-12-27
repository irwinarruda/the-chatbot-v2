import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseSync } from "vite";
import { expect, test } from "vitest";

const Source = path.resolve(import.meta.dirname, "../../src");
const Allowed = /^(?: biome-ignore |\/ <reference )/;

function hasComment(source: string, file = "source.tsx") {
  const { comments, errors } = parseSync(file, source);
  expect(errors, file).toEqual([]);
  return comments.some(({ value }) => !Allowed.test(value));
}

test("spots a comment wherever it is, and nothing else", () => {
  for (const source of [
    "// why\na();",
    "a(); // why",
    "a();\n  /* why */",
    "/** why */",
    "<p>{/* why */}</p>",
  ]) {
    expect(hasComment(source), source).toBe(true);
  }
  for (const source of [
    'const url = "https://a.dev//b";',
    'const text = "Use // to start a comment.";',
    "<p>either // or</p>",
    "// biome-ignore lint/style/useConst: why",
    '/// <reference types="a" />',
  ]) {
    expect(hasComment(source), source).toBe(false);
  }
});

test("production code has no comments: the reason goes in a name or a test", () => {
  const commented = readdirSync(Source, { recursive: true, encoding: "utf8" })
    .filter((file) => /(?<!\.gen)\.tsx?$/.test(file))
    .filter((file) => !file.startsWith("client/shared/components/ui/"))
    .filter((file) =>
      hasComment(readFileSync(path.join(Source, file), "utf8"), file),
    );
  expect(commented).toEqual([]);
});
