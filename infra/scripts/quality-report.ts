import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { evaluateGuards } from "~/infra/quality-gates/evaluate";
import type { GateResult } from "~/infra/quality-gates/gate";
import { BehaviorGuards } from "~/infra/quality-gates/guards";
import { createReport, renderReport } from "~/infra/quality-gates/report";
import { readTestRun } from "~/infra/quality-gates/test-run";

const directory = path.resolve(
  import.meta.dirname,
  "..",
  "..",
  "quality-report",
);
const jobs: Record<string, { result: string }> = JSON.parse(
  process.env.JOBS ?? "{}",
);
const testRuns = {
  ui: readOptional("ui.json", readTestRun),
  tests: readOptional("tests.json", readTestRun),
};
const report = createReport({
  commit: process.env.COMMIT_SHA ?? "local",
  runUrl: process.env.RUN_URL,
  checks: [
    {
      name: "Biome lint and format",
      command: "bun run ci",
      result: resultOf("biome"),
    },
    {
      name: "Typecheck",
      command: "bun run typecheck",
      result: resultOf("typecheck"),
    },
    {
      name: "UI tests",
      command: "bun run test:ui",
      result: resultOf("ui"),
      run: testRuns.ui,
    },
    {
      name: "Unit and integration tests",
      command: "bun run test",
      result: resultOf("tests"),
      run: testRuns.tests,
    },
    {
      name: "Build and bundle gates",
      command: "bun run gates",
      result: resultOf("gates"),
    },
  ],
  bundleGates:
    readOptional("gates.json", (gates) => gates as GateResult[]) ?? [],
  behaviorGates: evaluateGuards(BehaviorGuards, [
    ...(testRuns.ui?.tests ?? []),
    ...(testRuns.tests?.tests ?? []),
  ]),
});

const markdown = renderReport(report);
mkdirSync(directory, { recursive: true });
writeFileSync(
  path.join(directory, "report.json"),
  `${JSON.stringify(report, undefined, 2)}\n`,
);
writeFileSync(path.join(directory, "comment.md"), markdown);
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
}
console.log(markdown);
if (report.status === "fail") process.exitCode = 1;

function resultOf(job: string) {
  return jobs[job]?.result ?? "not run";
}

function readOptional<T>(file: string, parse: (content: unknown) => T) {
  const location = path.join(directory, file);
  if (!existsSync(location)) return undefined;
  return parse(JSON.parse(readFileSync(location, "utf8")));
}
