import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { z } from "zod";
import { GateResultSchema } from "~/infra/quality-gates/gate";
import { readResult } from "~/infra/quality-gates/read-result";

describe("results left by another job", () => {
  let directory: string;
  let file: string;
  const readGates = () =>
    readResult(file, (gates) => z.array(GateResultSchema).parse(gates));

  beforeEach(() => {
    directory = mkdtempSync(path.join(tmpdir(), "quality-result-"));
    file = path.join(directory, "gates.json");
  });

  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(directory, { recursive: true });
  });

  test("are read as they were written", () => {
    const gate = {
      id: "client-css",
      name: "All CSS",
      measured: "1.0 kB",
      limit: "≤ 2.0 kB",
      status: "pass",
      protects: "The first paint",
    };
    writeFileSync(file, JSON.stringify([gate]));

    expect(readGates()).toEqual([gate]);
  });

  test("are missing when the job left no file", () => {
    expect(readGates()).toBeUndefined();
  });

  test.each([
    ["was cut short", '[{"id": "client-css"'],
    ["has another shape", '[{"id": "client-css", "status": "unknown"}]'],
  ])(
    "count as missing, with the reason logged, when the file %s",
    (_reason, content) => {
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      writeFileSync(file, content);

      expect(readGates()).toBeUndefined();
      expect(log).toHaveBeenCalledWith(
        expect.stringContaining("gates.json cannot be read"),
        expect.any(Error),
      );
    },
  );
});
