import type { PackageBoundary, SizeBudget } from "./budgets";
import type { SizeMeasurement } from "./bundle";
import type { GateResult } from "./gate";
import type { BehaviorGuard } from "./guards";
import type { TestRun } from "./test-run";

export function evaluateSizes<Id extends string>(
  budgets: Record<Id, SizeBudget>,
  measurements: Record<Id, SizeMeasurement>,
): GateResult[] {
  return entriesOf(budgets).map(([id, budget]) => {
    const { bytes, subject, packages } = measurements[id];
    const ceiling = Math.floor(budget.baseline * (1 + budget.headroom));
    const isWithin = bytes <= ceiling;
    return {
      id,
      name: subject ? `${budget.name}: ${subject}` : budget.name,
      measured: formatBytes(bytes),
      limit: `≤ ${formatBytes(ceiling)}`,
      used: formatPercent(bytes / ceiling),
      change: formatChange(bytes, budget.baseline),
      status: isWithin ? "pass" : "fail",
      protects: budget.protects,
      diagnosis: isWithin
        ? undefined
        : [
            `${formatBytes(bytes - ceiling)} over the ceiling, ${formatBytes(bytes - budget.baseline)} over the baseline of ${formatBytes(budget.baseline)}.`,
            describeLargest(packages),
            `Load the new code on demand or drop it. If the growth is worth it, set the baseline in infra/quality-gates/budgets.ts to ${bytes} and say why in the pull request.`,
          ]
            .filter(Boolean)
            .join(" "),
    };
  });
}

export function evaluateBoundaries<Id extends string>(
  boundaries: Record<Id, PackageBoundary>,
  packages: Record<Id, string[]>,
): GateResult[] {
  return entriesOf(boundaries).map(([id, boundary]) => {
    const found = [
      ...new Set(packages[id].filter((name) => boundary.forbidden.test(name))),
    ].sort();
    return {
      id,
      name: boundary.name,
      measured: found.length === 0 ? "none forbidden" : `${found.length} found`,
      limit: boundary.limit,
      status: found.length === 0 ? "pass" : "fail",
      protects: boundary.protects,
      diagnosis:
        found.length === 0
          ? undefined
          : `Found ${found.join(", ")}. ${boundary.fix}`,
    };
  });
}

export function evaluateGuards(
  guards: Record<string, BehaviorGuard>,
  results: TestRun["tests"],
): GateResult[] {
  return Object.entries(guards).map(
    ([id, { pull, invariant, file, tests }]) => {
      const broken = tests.flatMap((title) => {
        const outcomes = results.filter(
          (test) => test.file === file && test.title === title,
        );
        if (outcomes.length === 0) return [`"${title}" did not run`];
        return outcomes.every(({ status }) => status === "passed")
          ? []
          : [`"${title}" ${outcomes.map(({ status }) => status).join(", ")}`];
      });
      return {
        id,
        name: invariant,
        measured: `${tests.length - broken.length} of ${tests.length} tests pass`,
        limit: "all pass",
        status: broken.length === 0 ? "pass" : "fail",
        protects: `#${pull}`,
        diagnosis:
          broken.length === 0
            ? undefined
            : `${file}: ${broken.join("; ")}. If the test was renamed or moved, update infra/quality-gates/guards.ts.`,
      };
    },
  );
}

export function formatBytes(bytes: number) {
  if (Math.abs(bytes) >= 10_000_000) return `${(bytes / 1e6).toFixed(2)} MB`;
  return `${(bytes / 1_000).toFixed(1)} kB`;
}

function formatPercent(ratio: number) {
  return `${(ratio * 100).toFixed(1)}%`;
}

function formatChange(bytes: number, baseline: number) {
  const change = bytes - baseline;
  if (Math.abs(change) < 50) return "same";
  return `${change > 0 ? "+" : "-"}${formatBytes(Math.abs(change))}`;
}

function describeLargest(packages: SizeMeasurement["packages"]) {
  if (!packages) return "";
  const largest = Object.entries(packages)
    .sort(([, left], [, right]) => right - left)
    .slice(0, 8)
    .map(([name, size]) => `${name} ${formatBytes(size)}`);
  return `Largest parts before minifying: ${largest.join(", ")}.`;
}

function entriesOf<Id extends string, Value>(record: Record<Id, Value>) {
  return Object.entries(record) as [Id, Value][];
}
