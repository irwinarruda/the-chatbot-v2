import type { GateResult, GateStatus } from "./gate";
import type { TestRun } from "./test-run";

export const ReportMarker = "<!-- the-chatbot-quality-gates -->";

export interface CoreCheck {
  name: string;
  command: string;
  result: string;
  run?: TestRun;
}

export interface QualityReport {
  status: GateStatus;
  commit: string;
  runUrl?: string;
  checks: CoreCheck[];
  bundleGates: GateResult[];
  behaviorGates: GateResult[];
}

export function createReport(
  report: Omit<QualityReport, "status">,
): QualityReport {
  const isPassing =
    report.checks.length > 0 &&
    report.checks.every(({ result }) => result === "success") &&
    report.bundleGates.length > 0 &&
    [...report.bundleGates, ...report.behaviorGates].every(
      ({ status }) => status === "pass",
    );
  return { ...report, status: isPassing ? "pass" : "fail" };
}

export function renderReport(report: QualityReport) {
  const { bundleGates, behaviorGates } = report;
  const gates = [...bundleGates, ...behaviorGates];
  const run = report.runUrl ? ` · [workflow run](${report.runUrl})` : "";
  return [
    ReportMarker,
    `## Quality gates: ${report.status === "pass" ? "✅ Pass" : "❌ Fail"}`,
    `Commit \`${report.commit.slice(0, 12)}\` · ${countPassing(gates)} gates pass${run}`,
    "### Core checks",
    renderTable(
      ["Check", "Command", "Result", "Tests", "Test time"],
      report.checks.map(({ name, command, result, run: tests }) => [
        name,
        `\`${command}\``,
        result === "success" ? "✅ Pass" : `❌ ${result}`,
        tests ? describeTests(tests) : "–",
        tests ? `${tests.seconds.toFixed(0)} s` : "–",
      ]),
    ),
    renderFailures(gates),
    "### Bundle budgets and boundaries",
    bundleGates.length > 0
      ? renderTable(
          ["Gate", "Measured", "Limit", "Used", "vs. baseline", "Status"],
          bundleGates.map((gate) => [
            gate.name,
            gate.measured,
            gate.limit,
            gate.used ?? "–",
            gate.change ?? "–",
            renderStatus(gate.status),
          ]),
        )
      : "❌ Not measured: the build or `bun run gates` stopped before it wrote its results.",
    `### Performance behavior (${countPassing(behaviorGates)})`,
    renderTable(
      ["Invariant", "From", "Measured", "Limit", "Status"],
      behaviorGates.map((gate) => [
        gate.name,
        gate.protects,
        gate.measured,
        gate.limit,
        renderStatus(gate.status),
      ]),
    ),
    "<sub>Limits, baselines and what is not gated: `docs/quality-gates.md`. This comment is updated on every push.</sub>",
  ]
    .filter(Boolean)
    .join("\n\n")
    .concat("\n");
}

export function renderTable(header: string[], rows: string[][]) {
  return [header, header.map(() => "---"), ...rows]
    .map((cells) => `| ${cells.map(escapeCell).join(" | ")} |`)
    .join("\n");
}

function renderFailures(gates: GateResult[]) {
  const failures = gates.filter(({ status }) => status === "fail");
  if (failures.length === 0) return "";
  return [
    "### What failed",
    ...failures.map(
      ({ id, name, measured, limit, diagnosis }) =>
        `- **${name}** (\`${id}\`): ${measured}, limit ${limit}. ${diagnosis ?? ""}`,
    ),
  ].join("\n");
}

function describeTests({ passed, failed, total }: TestRun) {
  const skipped = total - passed - failed;
  return [
    `${passed} passed`,
    failed > 0 ? `${failed} failed` : "",
    skipped > 0 ? `${skipped} skipped` : "",
  ]
    .filter(Boolean)
    .join(", ");
}

function countPassing(gates: GateResult[]) {
  const passing = gates.filter(({ status }) => status === "pass").length;
  return `${passing} of ${gates.length}`;
}

function renderStatus(status: GateStatus) {
  return status === "pass" ? "✅" : "❌";
}

function escapeCell(cell: string) {
  return cell.replaceAll("|", "\\|").replaceAll("\n", " ");
}
