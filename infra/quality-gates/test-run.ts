import path from "node:path";
import { z } from "zod";

const VitestReport = z.object({
  numTotalTests: z.number(),
  numPassedTests: z.number(),
  numFailedTests: z.number(),
  startTime: z.number(),
  testResults: z.array(
    z.object({
      name: z.string(),
      endTime: z.number(),
      assertionResults: z.array(
        z.object({ title: z.string(), status: z.string() }),
      ),
    }),
  ),
});

export interface TestRun {
  total: number;
  passed: number;
  failed: number;
  seconds: number;
  tests: { file: string; title: string; status: string }[];
}

export function readTestRun(report: unknown): TestRun {
  const run = VitestReport.parse(report);
  const end = Math.max(
    run.startTime,
    ...run.testResults.map(({ endTime }) => endTime),
  );
  return {
    total: run.numTotalTests,
    passed: run.numPassedTests,
    failed: run.numFailedTests,
    seconds: (end - run.startTime) / 1_000,
    tests: run.testResults.flatMap(({ name, assertionResults }) =>
      assertionResults.map(({ title, status }) => ({
        file: name.slice(name.lastIndexOf(`${path.sep}tests${path.sep}`) + 1),
        title,
        status,
      })),
    ),
  };
}
