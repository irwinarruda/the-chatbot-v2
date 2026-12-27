import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";

const Source = path.resolve(import.meta.dirname, "../../src");
const Comment =
  /(?:^|[\s;,{}()])(?:\/\/|\/\*)(?! biome-ignore |\/ <reference )/m;

test("spots a comment wherever it is, and nothing else", () => {
  for (const source of [
    "// why\na();",
    "a(); // why",
    "a();\n  /* why */",
    "/** why */",
    "<p>{/* why */}</p>",
  ]) {
    expect(source).toMatch(Comment);
  }
  for (const source of [
    'const url = "https://a.dev//b";',
    "// biome-ignore lint/style/useConst: why",
    '/// <reference types="a" />',
  ]) {
    expect(source).not.toMatch(Comment);
  }
});

test("production code has no comments: the reason goes in a name or a test", () => {
  const commented = readdirSync(Source, { recursive: true, encoding: "utf8" })
    .filter((file) => /(?<!\.gen)\.tsx?$/.test(file))
    .filter((file) => !file.startsWith("client/shared/components/ui/"))
    .filter((file) =>
      Comment.test(readFileSync(path.join(Source, file), "utf8")),
    );
  expect(commented).toEqual([]);
});
