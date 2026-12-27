import type { GateResult } from "~/infra/quality-gates/gate";
import {
  createReport,
  type QualityReport,
  ReportMarker,
  renderReport,
} from "~/infra/quality-gates/report";
import { readTestRun } from "~/infra/quality-gates/test-run";

const passingGate: GateResult = {
  id: "client-entry-js",
  name: "JS every page loads",
  measured: "836.3 kB",
  limit: "≤ 878.1 kB",
  used: "95.2%",
  change: "same",
  status: "pass",
  protects: "The first load",
};
const failingGate: GateResult = {
  ...passingGate,
  measured: "900.0 kB",
  status: "fail",
  diagnosis: "21.9 kB over the ceiling.",
};
const passing: Omit<QualityReport, "status"> = {
  commit: "0123456789abcdef",
  runUrl: "https://example.com/run",
  checks: [
    { name: "Typecheck", command: "bun run typecheck", result: "success" },
    {
      name: "UI tests",
      command: "bun run test:ui",
      result: "success",
      run: { total: 5, passed: 4, failed: 0, seconds: 61.6, tests: [] },
    },
  ],
  bundleGates: [passingGate],
  behaviorGates: [{ ...passingGate, id: "list-reads", protects: "#64" }],
};

describe("quality report", () => {
  test("passes only when every check and gate passed", () => {
    expect(createReport(passing).status).toBe("pass");
    const failing: Partial<QualityReport>[] = [
      { checks: [{ ...passing.checks[0], result: "failure" }] },
      { checks: [{ ...passing.checks[0], result: "cancelled" }] },
      { checks: [{ ...passing.checks[0], result: "not run" }] },
      { bundleGates: [failingGate] },
      { bundleGates: [] },
      { behaviorGates: [failingGate] },
    ];
    for (const change of failing) {
      expect(createReport({ ...passing, ...change }).status).toBe("fail");
    }
  });

  test("starts with the marker that lets the next push edit the same comment", () => {
    const markdown = renderReport(createReport(passing));

    expect(markdown.startsWith(`${ReportMarker}\n`)).toBe(true);
    expect(markdown).toContain("Quality gates: ✅ Pass");
    expect(markdown).toContain("Commit `0123456789ab`");
    expect(markdown).toContain("2 of 2 gates pass");
    expect(markdown).toContain("4 passed, 1 skipped | 62 s |");
    expect(markdown).not.toContain("What failed");
  });

  test("explains a failing gate above the tables", () => {
    const markdown = renderReport(
      createReport({ ...passing, bundleGates: [failingGate] }),
    );

    expect(markdown).toContain("Quality gates: ❌ Fail");
    expect(markdown).toContain(
      "- **JS every page loads** (`client-entry-js`): 900.0 kB, limit ≤ 878.1 kB. 21.9 kB over the ceiling.",
    );
  });

  test("says so when the build stopped before anything was measured", () => {
    const markdown = renderReport(
      createReport({ ...passing, bundleGates: [] }),
    );

    expect(markdown).toContain("❌ Not measured");
  });

  test("keeps a table whole when a cell has a pipe or a line break", () => {
    const markdown = renderReport(
      createReport({
        ...passing,
        bundleGates: [{ ...passingGate, name: "a|b\nc" }],
      }),
    );

    expect(markdown).toContain("| a\\|b c |");
  });
});

describe("test run", () => {
  test("reads counts, duration and repository paths from a Vitest report", () => {
    const run = readTestRun({
      numTotalTests: 2,
      numPassedTests: 1,
      numFailedTests: 1,
      startTime: 1_000,
      testResults: [
        {
          name: "/home/runner/work/app/app/tests/domain/chat/chat.test.ts",
          endTime: 3_500,
          assertionResults: [
            { title: "works", status: "passed" },
            { title: "breaks", status: "failed" },
          ],
        },
      ],
    });

    expect(run).toEqual({
      total: 2,
      passed: 1,
      failed: 1,
      seconds: 2.5,
      tests: [
        {
          file: "tests/domain/chat/chat.test.ts",
          title: "works",
          status: "passed",
        },
        {
          file: "tests/domain/chat/chat.test.ts",
          title: "breaks",
          status: "failed",
        },
      ],
    });
  });
});
