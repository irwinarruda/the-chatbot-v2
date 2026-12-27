import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

const Root = path.resolve(import.meta.dirname, "../..");
const Todos = "src/server/modules/todos";
const TodoScreen = "src/client/modules/todos/screens/TodoScreen";
const TodoApp = "src/client/modules/todos/app";
const ServerImports = `import "../b";\nimport "~/client/shared/stores/app";\nimport "~/server/production";\nimport "~/server/modules/chat/gateways/test.storage";`;

type Fixture = [rule: string, file: string, source: string];

const Bad: Fixture[] = [
  ["Use ~/ across", "src/client/libs/a/bad.ts", `import "../b";`],
  ["Use ~/ across", "tests/domain/todos/bad.test.ts", `import "../b";`],
  ["noEnum", "src/domain/todos/enum.ts", "export enum A { B }"],
  [
    "noConstEnum error",
    "src/domain/todos/const-enum.ts",
    "export const enum A { B }",
  ],
  [
    "noNestedTernary",
    "src/domain/todos/ternary.ts",
    "export const f = (a: number) => (a ? 1 : a > 2 ? 2 : 3);",
  ],
  ["noBarrelFile", "src/domain/todos/barrel.ts", `export { a } from "./a";`],
  ["noReExportAll", "src/domain/todos/all.ts", `export * from "./a";`],
  ["The domain imports only", "src/domain/todos/fs.ts", `import "node:fs";`],
  [
    "The domain imports only",
    "src/domain/todos/dynamic.ts",
    `export const load = () => import("~/contracts/http/todos/todo");`,
  ],
  [
    "noRestrictedGlobals",
    "src/domain/todos/process.ts",
    "export const a = process.argv;",
  ],
  [
    "Contracts import only",
    "src/contracts/http/todos/react.ts",
    `import "react";`,
  ],
  [
    "noRestrictedGlobals",
    "src/contracts/http/todos/bun.ts",
    "export const a = Bun.env;",
  ],
  [
    "noRestrictedGlobals",
    "src/contracts/http/todos/process.ts",
    "export const a = process.argv;",
  ],
  [
    "noRestrictedGlobals",
    "src/domain/todos/bun.ts",
    "export const a = Bun.env;",
  ],
  ["useFilenamingConvention", "src/domain/todos/TodoRule.ts", "export {};"],
  [
    "useFilenamingConvention",
    `${TodoApp}/services/todo-service.ts`,
    "export {};",
  ],
  [
    "useFilenamingConvention",
    "infra/migrations/123_add-todos.js",
    "export {};",
  ],
  [
    "never imports the client",
    "src/server/shared/config/client.ts",
    `import "~/client/router";`,
  ],
  [
    "reach the production graph",
    "src/server/shared/config/production.ts",
    `import "~/server/production";`,
  ],
  ["never wires a test double", "src/server/server.ts", ServerImports],
  [
    "noProcessEnv",
    `${Todos}/services/env.service.ts`,
    "export const a = process.env.A;",
  ],
  ["noConsole", `${Todos}/services/log.service.ts`, "console.log(1);"],
  [
    "A controller parses",
    `${Todos}/controllers/repository.controller.ts`,
    `import "~/server/modules/todos/repositories/todo.repository";`,
  ],
  [
    "A service imports",
    `${Todos}/services/http.service.ts`,
    `import "~/server/shared/http/utils/http";`,
  ],
  [
    "Depend on the gateway interface",
    `${Todos}/services/gateway.service.ts`,
    `import "~/server/modules/chat/gateways/pi.ai-chat";`,
  ],
  [
    "has no I/O of its own",
    `${Todos}/services/node.service.ts`,
    `import "node:crypto";`,
  ],
  [
    "A repository imports",
    `${Todos}/repositories/service.repository.ts`,
    `import "~/server/modules/todos/services/todo.service";`,
  ],
  [
    "A gateway imports",
    "src/server/modules/chat/gateways/repository.ts",
    `import "~/server/modules/chat/repositories/chat.repository";`,
  ],
  [
    "A util imports",
    `${Todos}/utils/gateway.ts`,
    `import "~/server/modules/chat/gateways/ai-chat";`,
  ],
  [
    "imports only lower levels",
    "src/server/modules/identity/services/up.service.ts",
    `import "~/server/modules/chat/services/chat.service";`,
  ],
  [
    "imports only lower levels",
    `${Todos}/services/sideways.service.ts`,
    `import "~/server/modules/notes/services/note.service";`,
  ],
  [
    "imports only lower levels",
    `${Todos}/services/lazy.service.ts`,
    `export const load = () => import("~/server/modules/mcp/services/mcp.service");`,
  ],
  [
    "imports only lower levels",
    "src/server/modules/brand-new/services/a.service.ts",
    `import "~/server/modules/todos/services/todo.service";`,
  ],
  [
    "implements the interface",
    "src/server/modules/chat/gateways/acme.speech.ts",
    "export class AcmeSpeech {}",
  ],
  [
    "SQL lives in the repository",
    `${Todos}/services/sql.service.ts`,
    "export const f = (db: Db) => db.sql<Row[]>`select 1`;",
  ],
  [
    "Only src/server/production.ts",
    `${Todos}/services/meta.service.ts`,
    "export const a = import.meta.env.A;",
  ],
  ["Use undefined", "src/domain/todos/null.ts", "export const a = null;"],
  [
    "Parse the payload",
    `${TodoApp}/repositories/ApiCast.ts`,
    "export const f = async (r: Response) => (await r.json()) as Todo;",
  ],
  [
    "Parse the payload",
    `${TodoApp}/repositories/ApiAnnotated.ts`,
    "export async function f(r: Response) { const a: Todo = await r.json(); return a; }",
  ],
  [
    "Parse the payload",
    `${TodoApp}/repositories/ApiLet.ts`,
    "export async function f(r: Response) { let a: Todo = await r.json(); a = await r.json(); return a; }",
  ],
  [
    "implements the interface",
    "src/server/modules/chat/gateways/acme.auth.ts",
    `import type { AuthGateway } from "~/server/modules/identity/gateways/auth";\nexport type A = AuthGateway;`,
  ],
  [
    "Parse the URL parameter",
    `${Todos}/controllers/web-missing.controller.ts`,
    "export const f = async ({ params }: A) => (await service.get(params.todoId)) === undefined;",
  ],
  [
    "Import the type at the top",
    "src/domain/todos/inline.ts",
    `export type A = import("~/server/production").B;`,
  ],
  [
    "implements the interface",
    `src/server/modules/cash-flow/gateways/google.sheets.ts`,
    `import "@googleapis/sheets";`,
  ],
  [
    "has no I/O of its own",
    `${Todos}/services/promises.service.ts`,
    `import "node:fs/promises";`,
  ],
  ["never the other way", "src/server/server.ts", ServerImports],
  ["never imports the client", "src/server/server.ts", ServerImports],
  ["Use ~/ across", "src/server/server.ts", ServerImports],
  [
    "Parse the URL parameter",
    `${Todos}/controllers/web-raw.controller.ts`,
    "export const f = ({ params }: A) => service.get(params.todoId);",
  ],
  ["ends in DTO", "src/domain/todos/dto.ts", "export type TodoDto = string;"],
  [
    "ends in DTO",
    "src/contracts/http/todos/schema.ts",
    `import { z } from "zod";\nexport const Todo = z.object({});`,
  ],
  [
    "Colors come from the theme",
    `${TodoScreen}/Hex.tsx`,
    `export const a = "#ff0000";`,
  ],
  [
    "Colors come from the theme",
    `${TodoScreen}/Arbitrary.tsx`,
    `export const A = () => <p className="p-2 bg-[#ff0000]" />;`,
  ],
  [
    "Colors come from the theme",
    `${TodoScreen}/Rgb.tsx`,
    "export const a = `rgba(0, 0, 0, 1)`;",
  ],
  [
    "no dark: variant",
    `${TodoScreen}/Dark.tsx`,
    `export const A = () => <p className="p-2 dark:bg-card" />;`,
  ],
  [
    "Brand text is text-brand-text",
    `${TodoScreen}/Brand.tsx`,
    `export const A = () => <p className="hover:text-primary p-2" />;`,
  ],
  [
    "tinted background",
    `${TodoScreen}/Tint.tsx`,
    `export const A = () => <p className="bg-success/10" />;`,
  ],
  [
    "palette is switched off",
    `${TodoScreen}/Hue.tsx`,
    `export const A = () => <p className="text-red-500" />;`,
  ],
  [
    "selects what it renders",
    `${TodoScreen}/Store.tsx`,
    "export const A = () => useApp().todos.length;",
  ],
  [
    "selects what it renders",
    `${TodoScreen}/State.tsx`,
    "export const A = () => useApp.getState().todos.length;",
  ],
  ["noAlert", `${TodoScreen}/Confirm.tsx`, `confirm("Sure?");`],
  [
    "noRestrictedElements",
    `${TodoScreen}/Raw.tsx`,
    `export const A = () => <textarea aria-label="a" />;`,
  ],
  [
    "noRestrictedElements",
    `${TodoScreen}/RawDialog.tsx`,
    "export const A = () => <dialog />;",
  ],
  [
    "noRestrictedElements",
    `${TodoScreen}/RawSelect.tsx`,
    `export const A = () => <select aria-label="a" />;`,
  ],
  [
    "through HTTP",
    `${TodoApp}/repositories/ApiServer.ts`,
    `import "~/server/modules/todos/services/todo.service";`,
  ],
  [
    "never reaches production code",
    `${TodoApp}/repositories/ApiMock.ts`,
    `import "~/client/mock/db";`,
  ],
  ["free of React", `${TodoApp}/services/ReactService.ts`, `import "react";`],
  [
    "from get()",
    `${TodoApp}/services/StoreService.ts`,
    `import "~/client/shared/stores/app";`,
  ],
  [
    "container picks the adapter",
    `${TodoApp}/services/AdapterService.ts`,
    `import "~/client/modules/todos/app/repositories/ApiTodoRepository";`,
  ],
  [
    "acts through useApp",
    `${TodoScreen}/Repository.tsx`,
    `import "~/client/modules/todos/app/repositories/TodoRepository";`,
  ],
  [
    "acts through useApp",
    "src/client/routes/container.tsx",
    `import "~/client/shared/container";`,
  ],
  ["No role lives here", "src/shared/helper.ts", "export {};"],
  ["No role lives here", `${Todos}/services/helper.ts`, "export {};"],
  ["No role lives here", "tests/todos/lost.test.ts", "export {};"],
  ["No role lives here", "tests/server/todos/view.test.tsx", "export {};"],
];

const ForbiddenImports: [message: string, folder: string, paths: string[]][] = [
  ...[
    "src",
    "src/server/shared/config",
    "src/server/shared/http/middleware",
    `${TodoApp}/services`,
    "src/client/mock",
    "src/client/routes",
  ].map((folder): [string, string, string[]] => [
    "Use ~/ across",
    folder,
    ["../b"],
  ]),
  ...["controllers", "services", "repositories", "gateways", "utils"].map(
    (role): [string, string, string[]] => [
      "noRestrictedImports",
      `${Todos}/${role}`,
      ["../b"],
    ],
  ),
  ["never reaches production code", "src", ["~/client/mock/db"]],
  ["never reaches production code", "src/client/libs", ["~/client/mock/db"]],
  ["never reaches production code", TodoScreen, ["~/client/mock/db"]],
  ["through HTTP", "src/client/libs", ["~/server/server"]],
  ["through HTTP", "src/client/mock", ["~/server/server"]],
  ["through HTTP", TodoScreen, ["~/server/server"]],
  ["acts through useApp", TodoScreen, ["~/client/libs/container/container"]],
  [
    "never imports the client",
    "src/server/shared/http/middleware",
    ["~/client/shared/stores/app"],
  ],
  [
    "free of React",
    `${TodoApp}/services`,
    [
      "@tanstack/react-router",
      "react-dom",
      "react-dom/client",
      "react/jsx-runtime",
      "~/client/routes/todo",
      "~/client/shared/components/ListEmptyState",
      "~/client/modules/todos/screens/TodoScreen",
    ],
  ],
  [
    "container picks the adapter",
    `${TodoApp}/services`,
    ["~/client/shared/app/gateways/CookiePrefsGateway"],
  ],
  [
    "has no I/O of its own",
    `${Todos}/services`,
    ["crypto", "fs", "fs/promises", "path", "pg", "postgres"],
  ],
  [
    "Depend on the gateway interface",
    `${Todos}/repositories`,
    ["~/server/modules/chat/gateways/pi.ai-chat"],
  ],
];

for (const [message, folder, paths] of ForbiddenImports) {
  for (const [index, imported] of paths.entries()) {
    const name = message.replace(/\W+/g, "-").toLowerCase();
    Bad.push([
      message,
      `${folder}/${name}-${index}.ts`,
      `import "${imported}";`,
    ]);
  }
}

const Good: [file: string, source: string][] = [
  ["src/domain/todos/fine.ts", `export const a = undefined;`],
  [
    `${Todos}/services/fine.service.ts`,
    `import "~/server/modules/chat/services/chat.service";\nimport "~/server/modules/chat/gateways/ai-chat";\nimport "./other.service";`,
  ],
  [
    "src/server/modules/mcp/services/fine.service.ts",
    `import "~/server/modules/todos/services/todo.service";`,
  ],
  [
    "src/server/modules/chat/gateways/acme.ai-chat.ts",
    `import type { AiChatGateway } from "./ai-chat";\nexport type A = AiChatGateway;`,
  ],
  [
    `${Todos}/controllers/web-compared.controller.ts`,
    "export const f = ({ params }: A) => body.id !== params.todoId;",
  ],
  [
    "src/server/modules/chat/gateways/acme.voice.ts",
    `import type { Voice } from "~/server/modules/chat/gateways/voice";\nexport type A = Voice;`,
  ],
  [
    `${Todos}/controllers/web-parsed.controller.ts`,
    "export const f = ({ params }: A) => service.get(z.uuid().parse(params.todoId));",
  ],
  [
    `${TodoScreen}/Fine.tsx`,
    `import { useApp } from "~/client/shared/stores/app";\nexport const A = () => <p className="bg-primary text-primary-foreground border-brand/25">{useApp((state) => state.todos).length}</p>;`,
  ],
];

let found: Map<string, string[]>;
let directory: string;

beforeAll(() => {
  directory = mkdtempSync(path.join(tmpdir(), "biome-rules-"));
  cpSync(path.join(Root, "infra/biome"), path.join(directory, "infra/biome"), {
    recursive: true,
  });
  cpSync(path.join(Root, "biome.json"), path.join(directory, "biome.json"));
  writeFileSync(path.join(directory, ".gitignore"), "node_modules");
  for (const [file, source] of [
    ...Bad.map(([, file, source]) => [file, source]),
    ...Good,
  ]) {
    mkdirSync(path.dirname(path.join(directory, file)), { recursive: true });
    writeFileSync(path.join(directory, file), source);
  }
  const { stdout } = spawnSync(
    path.join(Root, "node_modules/.bin/biome"),
    ["lint", "--reporter=json", "--max-diagnostics=none"],
    { cwd: directory, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  found = new Map();
  for (const { category, severity, message, location } of JSON.parse(stdout)
    .diagnostics) {
    const file = location.path?.file ?? location.path;
    const text =
      typeof message === "string" ? message : JSON.stringify(message);
    found.set(file, [
      ...(found.get(file) ?? []),
      `${category} ${severity} ${text}`,
    ]);
  }
});

afterAll(() => rmSync(directory, { recursive: true, force: true }));

describe("biome.json", () => {
  test.each(Bad)("%s: rejects %s", (rule, file) => {
    expect(found.get(file)?.join("\n") ?? "").toContain(rule);
  });

  test.each(Good)("accepts %s", (file) => {
    expect(found.get(file) ?? []).toEqual([]);
  });

  test("every plugin has a fixture that trips it", () => {
    const { plugins } = JSON.parse(
      readFileSync(path.join(Root, "biome.json"), "utf8"),
    );
    const untested = plugins
      .map((plugin: { path: string }) => plugin.path)
      .filter((file: string) => {
        const source = readFileSync(path.join(Root, file), "utf8");
        const messages = [
          ...source.matchAll(/(?:message|\$message) = "([^"]+)"/g),
        ].map((match) => match[1]);
        return messages.some(
          (message) => !Bad.some(([rule]) => message.includes(rule)),
        );
      });
    expect(untested).toEqual([]);
  });

  test("uses no nursery rule, which a Biome release can rename", () => {
    const source = readFileSync(path.join(Root, "biome.json"), "utf8");
    expect(source).not.toContain('"nursery"');
  });
});
