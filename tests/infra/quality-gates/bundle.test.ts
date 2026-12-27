import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PackageBoundaries } from "~/infra/quality-gates/budgets";
import { measureBundle } from "~/infra/quality-gates/bundle";
import { evaluateBoundaries } from "~/infra/quality-gates/evaluate";

interface ChunkOptions {
  isEntry?: boolean;
  source?: string;
  imports?: string[];
  dynamicImports?: string[];
  modules?: string[];
}

function chunk(fileName: string, options: ChunkOptions = {}) {
  return {
    fileName,
    isEntry: options.isEntry ?? false,
    source: options.source,
    imports: options.imports ?? [],
    dynamicImports: options.dynamicImports ?? [],
    modules: Object.fromEntries(
      (options.modules ?? []).map((module) => [module, 10]),
    ),
  };
}

function page(route: string) {
  return `src/client/routes/${route}.tsx?tsr-split=component`;
}

const client = [
  chunk("assets/index-aaaaaaaa.js", {
    isEntry: true,
    dynamicImports: ["assets/notes-aaaaaaaa.js", "assets/chat-aaaaaaaa.js"],
    modules: ["node_modules/react-dom/index.js"],
  }),
  chunk("assets/notes-aaaaaaaa.js", {
    source: page("notes"),
    imports: ["assets/index-aaaaaaaa.js"],
  }),
  chunk("assets/note-aaaaaaaa.js", {
    source: page("notes/$noteId"),
    imports: ["assets/index-aaaaaaaa.js", "assets/shared-aaaaaaaa.js"],
    dynamicImports: ["assets/Editor.client-aaaaaaaa.js"],
  }),
  chunk("assets/chat-aaaaaaaa.js", { source: page("chat/index") }),
  chunk("assets/shared-aaaaaaaa.js"),
  chunk("assets/Editor.client-aaaaaaaa.js", {
    modules: ["node_modules/@mdxeditor/editor/dist/index.js"],
  }),
];
const server = [
  chunk("index.mjs", { isEntry: true, dynamicImports: ["ssr.mjs"] }),
  chunk("ssr.mjs", { dynamicImports: ["router.mjs"] }),
  chunk("router.mjs", {
    imports: ["google.mjs"],
    dynamicImports: ["compiler.mjs"],
  }),
  chunk("google.mjs", {
    modules: ["node_modules/@googleapis/sheets/build/index.js"],
  }),
  chunk("compiler.mjs", {
    imports: ["jsdom"],
    modules: ["node_modules/@shikijs/langs/dist/ts.mjs"],
  }),
];
const sizes: Record<string, number> = {
  "public/assets/index-aaaaaaaa.js": 100,
  "public/assets/notes-aaaaaaaa.js": 20,
  "public/assets/note-aaaaaaaa.js": 30,
  "public/assets/chat-aaaaaaaa.js": 45,
  "public/assets/shared-aaaaaaaa.js": 5,
  "public/assets/Editor.client-aaaaaaaa.js": 400,
  "public/assets/index-aaaaaaaa.css": 7,
  "server/index.mjs": 1,
  "server/ssr.mjs": 2,
  "server/router.mjs": 4,
  "server/google.mjs": 8,
  "server/compiler.mjs": 16,
  "server/node_modules/jsdom/index.js": 60,
  "server/node_modules/@exodus/bytes/index.js": 3,
};

describe("bundle measurements", () => {
  let output: string;

  beforeEach(() => {
    output = mkdtempSync(path.join(tmpdir(), "quality-gates-"));
    for (const [file, size] of Object.entries(sizes)) {
      mkdirSync(path.dirname(path.join(output, file)), { recursive: true });
      writeFileSync(path.join(output, file), "x".repeat(size));
    }
  });

  afterEach(() => {
    rmSync(output, { recursive: true });
  });

  test("weighs what the browser loads at first, per page and in total", () => {
    const measured = measureBundle({ client, nitro: server }, output).sizes;

    expect(measured["client-entry-js"].bytes).toBe(100);
    expect(measured["client-page-js"]).toMatchObject({
      bytes: 155,
      subject: "/notes/$noteId",
    });
    expect(measured["client-largest-chunk"]).toMatchObject({
      bytes: 400,
      subject: "Editor.client",
      packages: { "@mdxeditor/editor": 10 },
    });
    expect(measured["client-total-js"].bytes).toBe(600);
    expect(measured["client-css"].bytes).toBe(7);
  });

  test("weighs the server up to its first answer, without what it loads later", () => {
    const measured = measureBundle({ client, nitro: server }, output).sizes;

    expect(measured["server-boot-js"].bytes).toBe(15);
    expect(measured["server-total-js"].bytes).toBe(31);
  });

  test("counts a package linked from two places once", () => {
    symlinkSync(
      path.join(output, "server/node_modules/jsdom"),
      path.join(output, "server/node_modules/jsdom-link"),
    );
    const measured = measureBundle({ client, nitro: server }, output).sizes;

    expect(measured["server-node-modules"]).toEqual({
      bytes: 63,
      packages: { jsdom: 60, "@exodus/bytes": 3 },
    });
  });

  test("accepts code that is loaded on demand", () => {
    const { packages } = measureBundle({ client, nitro: server }, output);

    expect(
      evaluateBoundaries(PackageBoundaries, packages).map(
        ({ status }) => status,
      ),
    ).toEqual(["pass", "pass", "pass", "pass"]);
  });

  test.each([
    [
      "client-server-code",
      "postgres",
      {
        client: [
          ...client.slice(0, -1),
          chunk("assets/Editor.client-aaaaaaaa.js", {
            modules: ["node_modules/postgres/src/index.js"],
          }),
        ],
        nitro: server,
      },
    ],
    [
      "client-editor-on-demand",
      "@mdxeditor/editor",
      {
        client: client.map((item) =>
          item.source === page("chat/index")
            ? { ...item, imports: ["assets/Editor.client-aaaaaaaa.js"] }
            : item,
        ),
        nitro: server,
      },
    ],
    [
      "server-google-clients",
      "googleapis",
      {
        client,
        nitro: server.map((item) =>
          item.fileName === "google.mjs"
            ? { ...item, modules: { "node_modules/googleapis/index.js": 10 } }
            : item,
        ),
      },
    ],
    [
      "server-compiler-on-demand",
      "@shikijs/langs, jsdom",
      {
        client,
        nitro: server.map((item) =>
          item.fileName === "router.mjs"
            ? { ...item, imports: ["compiler.mjs"] }
            : item,
        ),
      },
    ],
  ])("%s names the packages that crossed it: %s", (id, names, report) => {
    const { packages } = measureBundle(report, output);
    const failed = evaluateBoundaries(PackageBoundaries, packages).filter(
      ({ status }) => status === "fail",
    );

    expect(failed.map((gate) => gate.id)).toEqual([id]);
    expect(failed[0].diagnosis).toContain(`Found ${names}.`);
  });

  test("refuses to pass when the build recorded nothing to measure", () => {
    expect(() => measureBundle({ client }, output)).toThrow('no "nitro"');
    expect(() =>
      measureBundle({ client: client.slice(0, 1), nitro: server }, output),
    ).toThrow("no page");
  });
});
