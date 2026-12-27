import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PackageBoundaries, SizeBudgets } from "~/infra/quality-gates/budgets";
import { measureBundle } from "~/infra/quality-gates/bundle";
import {
  evaluateBoundaries,
  evaluateSizes,
} from "~/infra/quality-gates/evaluate";

const root = path.resolve(import.meta.dirname, "..", "..");
const directory = path.join(root, "quality-report");

const measurements = measureBundle(
  JSON.parse(readFileSync(path.join(directory, "bundle.json"), "utf8")),
  path.join(root, ".output"),
);
const gates = [
  ...evaluateSizes(SizeBudgets, measurements.sizes),
  ...evaluateBoundaries(PackageBoundaries, measurements.packages),
];
writeFileSync(
  path.join(directory, "gates.json"),
  `${JSON.stringify(gates, undefined, 2)}\n`,
);

console.table(
  Object.fromEntries(
    gates.map(({ id, measured, limit, used, change, status }) => [
      id,
      {
        measured,
        limit,
        used: used ?? "",
        "vs. baseline": change ?? "",
        status,
      },
    ]),
  ),
);
const failures = gates.filter(({ status }) => status === "fail");
for (const { id, name, measured, limit, diagnosis } of failures) {
  console.error(`\n✗ ${id} (${name}): ${measured}, limit ${limit}`);
  console.error(`  ${diagnosis}`);
}
if (failures.length > 0) process.exitCode = 1;
else console.log(`All ${gates.length} bundle gates pass.`);
