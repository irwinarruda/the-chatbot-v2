import { readdirSync, readFileSync } from "node:fs";
import { PackageBoundaries } from "~/infra/quality-gates/budgets";
import {
  evaluateBoundaries,
  evaluateGuards,
  evaluateSizes,
} from "~/infra/quality-gates/evaluate";

const budgets = {
  page: { name: "Page", baseline: 1_000, headroom: 0.1, protects: "Loading" },
};

describe("size budgets", () => {
  test("pass up to the ceiling and show how much of it is used", () => {
    const [gate] = evaluateSizes(budgets, {
      page: { bytes: 1_100, subject: "/kanban" },
    });

    expect(gate).toMatchObject({
      name: "Page: /kanban",
      measured: "1.1 kB",
      limit: "≤ 1.1 kB",
      used: "100.0%",
      change: "+0.1 kB",
      status: "pass",
    });
    expect(gate.diagnosis).toBeUndefined();
  });

  test("fail one byte above it with what grew and how to accept it", () => {
    const [gate] = evaluateSizes(budgets, {
      page: { bytes: 1_101, packages: { small: 1_000, large: 2_000 } },
    });

    expect(gate.status).toBe("fail");
    expect(gate.diagnosis).toContain("over the baseline of 1.0 kB");
    expect(gate.diagnosis).toContain("large 2.0 kB, small 1.0 kB");
    expect(gate.diagnosis).toContain("budgets.ts to 1101");
  });

  test("show a smaller bundle as a gain", () => {
    const [gate] = evaluateSizes(budgets, { page: { bytes: 500 } });

    expect(gate).toMatchObject({ change: "-0.5 kB", status: "pass" });
  });
});

describe("package boundaries", () => {
  const boundaries = {
    browser: {
      name: "Browser",
      limit: "none",
      forbidden: /^pg$/,
      protects: "Size",
      fix: "Move it.",
    },
  };

  test("name every forbidden package once", () => {
    expect(
      evaluateBoundaries(boundaries, { browser: ["pg", "react", "pg"] })[0],
    ).toMatchObject({
      measured: "1 found",
      status: "fail",
      diagnosis: "Found pg. Move it.",
    });
    expect(
      evaluateBoundaries(boundaries, { browser: ["pg-like"] })[0].status,
    ).toBe("pass");
  });
});

describe("package boundary patterns", () => {
  test.each([
    ["client-server-code", "src/server/shared/http/utils/web-auth-cookie.ts"],
    ["client-server-code", "src/server/production.ts"],
    ["client-server-code", "src/modules/todos/server/services/todo.service.ts"],
    ["production-demo-code", "src/client/mock/db.ts"],
    ["production-demo-code", "src/client/shared/container/dev.ts"],
    ["server-compiler-on-demand", "dompurify"],
  ] as const)("%s forbids %s", (id, name) => {
    expect(PackageBoundaries[id].forbidden.test(name)).toBe(true);
  });

  test("the server code it forbids is where the repository keeps it", () => {
    const { forbidden } = PackageBoundaries["client-server-code"];
    const kept = readdirSync("src", { recursive: true, encoding: "utf8" })
      .map((file) => `src/${file}`)
      .filter((file) => /\/server\/.*\.service\.ts$/.test(file));

    expect(kept.length).toBeGreaterThan(10);
    expect(kept.filter((file) => !forbidden.test(file))).toEqual([]);
  });

  test("the doubles it forbids are where the repository keeps them", () => {
    const { forbidden } = PackageBoundaries["production-demo-code"];
    const doubles = readdirSync("src", { recursive: true, encoding: "utf8" })
      .map((file) => `src/${file}`)
      .filter((file) => file.endsWith(".ts"))
      .filter((file) =>
        /class (Test|Fixed|Memory|Scripted)\w+\s+implements/.test(
          readFileSync(file, "utf8"),
        ),
      );

    expect(doubles.length).toBeGreaterThan(10);
    expect(doubles.filter((file) => !forbidden.test(file))).toEqual([]);
  });

  test("the browser may hold what TanStack Start leaves of a middleware or a server function", () => {
    const { forbidden } = PackageBoundaries["client-server-code"];

    expect(forbidden.test("src/server/shared/http/middleware/auth.ts")).toBe(
      false,
    );
    expect(
      forbidden.test("src/server/shared/http/functions/load-privacy.ts"),
    ).toBe(false);
  });
});

describe("behavior guards", () => {
  const guards = {
    cap: {
      pull: 57,
      invariant: "It is capped",
      file: "tests/a.test.ts",
      tests: ["caps", "says so"],
    },
  };
  const result = (
    title: string,
    status = "passed",
    file = "tests/a.test.ts",
  ) => ({
    file,
    title,
    status,
  });

  test("pass when every named test passed", () => {
    expect(
      evaluateGuards(guards, [result("caps"), result("says so")])[0],
    ).toMatchObject({
      measured: "2 of 2 tests pass",
      protects: "#57",
      status: "pass",
    });
  });

  test.each([
    [
      "failed",
      [result("caps"), result("says so", "failed")],
      '"says so" failed',
    ],
    ["was skipped", [result("caps"), result("says so", "skipped")], "skipped"],
    ["was removed", [result("caps")], '"says so" did not run'],
    [
      "moved to another file",
      [result("caps"), result("says so", "passed", "tests/b.test.ts")],
      '"says so" did not run',
    ],
  ])("fail when a test %s", (_reason, results, diagnosis) => {
    const [gate] = evaluateGuards(guards, results);

    expect(gate).toMatchObject({
      measured: "1 of 2 tests pass",
      status: "fail",
    });
    expect(gate.diagnosis).toContain(diagnosis);
  });
});
