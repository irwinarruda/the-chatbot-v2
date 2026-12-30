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
const Todos = "src/modules/todos/server";
const TodoScreen = "src/modules/todos/client/screens/TodoScreen";
const TodoApp = "src/modules/todos/client/app";
const ServerImports = `import "../b";\nimport "~/client/shared/stores/app";\nimport "~/server/production";\nimport "~/modules/chat/server/gateways/fixed.storage";`;

type Fixture = [rule: string, file: string, source: string];

const Bad: Fixture[] = [
  ["Use ~/ across", "src/client/libs/a/bad.ts", `import "../b";`],
  ["Use ~/ across", "tests/domain/todos/bad.test.ts", `import "../b";`],
  ["noEnum", "src/modules/todos/domain/enum.ts", "export enum A { B }"],
  [
    "noConstEnum error",
    "src/modules/todos/domain/const-enum.ts",
    "export const enum A { B }",
  ],
  [
    "noNestedTernary",
    "src/modules/todos/domain/ternary.ts",
    "export function f(a: number) { return a ? 1 : a > 2 ? 2 : 3; }",
  ],
  [
    "noBarrelFile",
    "src/modules/todos/domain/barrel.ts",
    `export { a } from "./a";`,
  ],
  [
    "noImportCycles",
    "src/modules/todos/domain/cycle-a.ts",
    `import { b } from "./cycle-b";\nexport const a = b;`,
  ],
  [
    "noImportCycles",
    "src/modules/todos/domain/cycle-b.ts",
    `import { a } from "./cycle-a";\nexport const b = a;`,
  ],
  [
    "noFloatingPromises",
    `${Todos}/services/floating.service.ts`,
    "async function save() {}\nexport function f() { save(); }",
  ],
  [
    "useConsistentFunctionStyle",
    `${Todos}/services/arrow.service.ts`,
    "export const f = () => 1;",
  ],
  [
    "useConsistentBooleanName",
    `${Todos}/services/boolean.service.ts`,
    "export const ready = 1 > 2;",
  ],
  [
    "useConsistentMethodSignatures",
    `${TodoApp}/services/SignatureService.ts`,
    "export type S = { save: (id: string) => void };",
  ],
  [
    "Write it as a method",
    `${TodoApp}/services/ArrowService.ts`,
    "export const createA: ServiceCreator<A> = (set) => ({ save: (id) => set({ id }) });",
  ],
  [
    "Write it as a method",
    `${Todos}/services/callback.service.ts`,
    "export function f(a: A) { return a.open({ onRead: function () { return 1; } }); }",
  ],
  [
    "Put a helper below the service",
    `${TodoApp}/services/CreatorHelperService.ts`,
    "export const createA: ServiceCreator<A> = (set) => {\n  let latest = 0;\n  function next() { set({ latest: ++latest }); }\n  return { next };\n};",
  ],
  [
    "Put a helper below the service",
    `${TodoApp}/services/ActionHelperService.ts`,
    "export const createA: ServiceCreator<A> = (set) => ({\n  save() {\n    const finish: Finish = (id) => set({ id });\n    finish(1);\n  },\n});",
  ],
  [
    "useNodejsImportProtocol",
    "src/server/shared/config/node.ts",
    `import "path";`,
  ],
  [
    "A closed set of ours",
    "src/modules/todos/domain/union.ts",
    `export type Side = "left" | "right";`,
  ],
  [
    "A closed set of ours",
    `${TodoApp}/services/UnionService.ts`,
    `export type S = { side?: "left" | "right" };`,
  ],
  [
    "noNestedTernary",
    `${TodoScreen}/Nested.tsx`,
    "export function A(p: P) { return p.a ? <i /> : p.b ? <b /> : <u />; }",
  ],
  [
    "noStaticOnlyClass",
    "src/modules/todos/domain/static-only.ts",
    "export class A { static b() { return 1; } }",
  ],
  ["useConst", "src/modules/todos/domain/let.ts", "let a = 1;\nexport { a };"],
  [
    "useNullishCoalescing",
    "src/modules/todos/domain/or.ts",
    "export function f(a: string | undefined) { return a || undefined; }",
  ],
  [
    "Declare a shape with type",
    "src/modules/todos/domain/interface.ts",
    "export interface A { b: string }",
  ],
  [
    "Declare a shape with type",
    "tests/support/interface.ts",
    "export interface A extends B { c: string }",
  ],
  [
    "A function with a name is a function declaration",
    `${TodoScreen}/TypedArrow.tsx`,
    "export const onSave: SubmitEventHandler = (event) => event.preventDefault();",
  ],
  [
    "Check it with an if before you call it",
    `${Todos}/services/optional-call.service.ts`,
    "export function f(a: A) { a.onProgress?.(1); }",
  ],
  [
    "Await it",
    "tests/server/todos/unawaited.test.ts",
    "expect(save()).rejects.toThrow();",
  ],
  [
    "Await it",
    "tests/server/todos/unawaited-not.test.ts",
    "expect(save()).resolves.not.toThrow();",
  ],
  [
    "Query by role, label or visible text",
    "tests/client/todos/ClassName.test.tsx",
    `container.querySelector("li .todo-row");`,
  ],
  [
    "Query by role, label or visible text",
    "tests/client/todos/ClassNames.test.tsx",
    `container.getElementsByClassName("todo-row");`,
  ],
  [
    "A database row stays private",
    `${Todos}/repositories/row.repository.ts`,
    "export type DbTodo = { id: string };",
  ],
  [
    "A repository has no base class",
    `${Todos}/repositories/base.repository.ts`,
    "export class TodoRepository extends CrudRepository {}",
  ],
  [
    "A payload has one schema",
    "src/modules/todos/contracts/http/handwritten.ts",
    "export type TodoResponseDTO = { id: string };",
  ],
  [
    "Take it out first",
    `${TodoApp}/services/InlineReadService.ts`,
    "export const createA: ServiceCreator<A> = (set, get) => ({ save() { set({ id: get().id }); } });",
  ],
  [
    "Set it inside a try whose finally",
    `${TodoApp}/services/LoadingFlagService.ts`,
    "export const createA: ServiceCreator<A> = (set) => ({\n  async load() {\n    set({ isTodosLoading: true });\n    await read();\n    set({ isTodosLoading: false });\n  },\n});",
  ],
  [
    "Set it inside a try whose finally",
    `${TodoApp}/services/PrefixedFlagService.ts`,
    "export const createA: ServiceCreator<A> = (set) => ({\n  submit() {\n    set({ isTodoSubmitting: true });\n  },\n});",
  ],
  [
    "Set it inside a try whose finally",
    `${TodoApp}/services/UpdaterFlagService.ts`,
    "export const createA: ServiceCreator<A> = (set) => ({\n  submit() {\n    set((state) => ({ todos: state.todos, isTodoSubmitting: true }));\n  },\n});",
  ],
  [
    "A private helper of a service starts with _",
    `${TodoApp}/services/HelperNameService.ts`,
    "function submit() {}\nexport function run() { submit(); }",
  ],
  [
    "A service never imports another one",
    `${TodoApp}/services/SiblingService.ts`,
    `import type { A } from "~/modules/chat/client/app/services/ChatService";\nexport type B = A;`,
  ],
  [
    "A service never imports another one",
    `${TodoApp}/services/NeighborService.ts`,
    `import type { A } from "./TodoService";\nexport type B = A;`,
  ],
  [
    "noRestrictedGlobals",
    `${TodoApp}/services/BrowserService.ts`,
    "export function f() { return window.location.href; }",
  ],
  [
    "their copy included",
    `${TodoApp}/services/CopyService.ts`,
    `import "~/client/shared/i18n/dictionary";`,
  ],
  [
    "useFilenamingConvention",
    `${TodoApp}/services/TodoStore.ts`,
    "export const a = 1;",
  ],
  [
    "useFilenamingConvention",
    `${TodoApp}/repositories/TodoRepository.ts`,
    "export const a = 1;",
  ],
  [
    "useFilenamingConvention",
    `${TodoApp}/entities/todo-draft.ts`,
    "export const a = 1;",
  ],
  [
    "useFilenamingConvention",
    "src/modules/todos/client/parsers/todoSearch.ts",
    "export const a = 1;",
  ],
  [
    "A closed set of ours",
    `${TodoScreen}/Union.tsx`,
    `export type P = { side?: "left" | "right" };`,
  ],
  [
    "Select one value for each useApp",
    `${TodoScreen}/WholeSelector.tsx`,
    "export function A() { return useApp((state) => state).todos.length; }",
  ],
  [
    "Select one value for each useApp",
    `${TodoScreen}/ObjectSelector.tsx`,
    "export function A() { return useApp((state) => ({ a: state.todos })).a.length; }",
  ],
  [
    "Name a handler",
    `${TodoScreen}/HandlerName.tsx`,
    "export function A() {\n  function handleSave() {}\n\n  return <Button onClick={handleSave} />;\n}",
  ],
  [
    "Leave a blank line before the return",
    `${TodoScreen}/TightReturn.tsx`,
    "export function A() {\n  const t = useDictionary();\n  return <p>{t.a}</p>;\n}",
  ],
  [
    "variables come before functions",
    `${TodoScreen}/LateVariable.tsx`,
    "export function A() {\n  function onSave() {}\n\n  const t = useDictionary();\n\n  return <p onClick={onSave}>{t.a}</p>;\n}",
  ],
  [
    "effects come last",
    `${TodoScreen}/EarlyEffect.tsx`,
    "export function A() {\n  useEffect(() => {\n    load();\n  }, []);\n\n  function onSave() {}\n\n  return <p onClick={onSave} />;\n}",
  ],
  [
    "Leave no empty line inside JSX",
    `${TodoScreen}/EmptyLine.tsx`,
    "export function A() {\n  return (\n    <div>\n      <i />\n\n      <b />\n    </div>\n  );\n}",
  ],
  [
    "With nothing to render on one side",
    `${TodoScreen}/EmptyBranch.tsx`,
    "export function A(p: P) { return <p>{p.isShown ? <i /> : null}</p>; }",
  ],
  [
    "React Compiler memoizes",
    `${TodoScreen}/Memo.tsx`,
    "export function A(p: P) { return <p>{useMemo(() => count(p), [p])}</p>; }",
  ],
  [
    "Import a file of the same folder with ./",
    `${Todos}/services/sibling.service.ts`,
    `import "~/modules/todos/server/services/todo.service";`,
  ],
  [
    "Entities, repositories and gateways sit below",
    `${TodoApp}/repositories/ApiStoreRepository.ts`,
    `import "~/client/shared/container";`,
  ],
  [
    "Entities, repositories and gateways sit below",
    `${TodoApp}/entities/TodoDraft.ts`,
    `import "~/modules/todos/client/app/services/TodoService";`,
  ],
  [
    "What sits beside a screen is private",
    "src/modules/home/client/screens/HomeScreen/Borrowed.tsx",
    `import "~/modules/todos/client/screens/TodoScreen/TodoRow";`,
  ],
  [
    "The service comes first",
    `${TodoApp}/services/HelperFirstService.ts`,
    "function _submit() {}\n\nexport const createA: ServiceCreator<A> = () => ({\n  save() {\n    _submit();\n  },\n});",
  ],
  [
    "Write it as a method",
    `${Todos}/services/this-function.service.ts`,
    "export function f(a: A) { return a.open({ onRead: function () { return this.b; } }); }",
  ],
  [
    "No clock or chance of its own",
    `${Todos}/services/clock.service.ts`,
    "export function f() { return new Date(); }",
  ],
  [
    "Fail with a domain error",
    "src/modules/todos/domain/plain-error.ts",
    `export function f() { throw new Error("broken"); }`,
  ],
  [
    "noRestrictedGlobals",
    `${Todos}/services/fetch.service.ts`,
    `export function f() { return fetch("https://example.com"); }`,
  ],
  ["noReExportAll", "src/modules/todos/domain/all.ts", `export * from "./a";`],
  [
    "The domain imports only",
    "src/modules/todos/domain/fs.ts",
    `import "node:fs";`,
  ],
  [
    "The domain imports only",
    "src/modules/todos/domain/dynamic.ts",
    `export const load = () => import("~/modules/todos/contracts/http/todo");`,
  ],
  [
    "noRestrictedGlobals",
    "src/modules/todos/domain/process.ts",
    "export const a = process.argv;",
  ],
  [
    "Contracts import only",
    "src/modules/todos/contracts/http/react.ts",
    `import "react";`,
  ],
  [
    "noRestrictedGlobals",
    "src/modules/todos/contracts/http/bun.ts",
    "export const a = Bun.env;",
  ],
  [
    "noRestrictedGlobals",
    "src/modules/todos/contracts/http/process.ts",
    "export const a = process.argv;",
  ],
  [
    "noRestrictedGlobals",
    "src/modules/todos/domain/bun.ts",
    "export const a = Bun.env;",
  ],
  [
    "useFilenamingConvention",
    "src/modules/todos/domain/TodoRule.ts",
    "export {};",
  ],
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
    `import "~/modules/todos/server/repositories/todo.repository";`,
  ],
  [
    "A service imports",
    `${Todos}/services/http.service.ts`,
    `import "~/server/shared/http/utils/http";`,
  ],
  [
    "Depend on the gateway interface",
    `${Todos}/services/gateway.service.ts`,
    `import "~/modules/chat/server/gateways/pi.ai-chat";`,
  ],
  [
    "has no I/O of its own",
    `${Todos}/services/node.service.ts`,
    `import "node:crypto";`,
  ],
  [
    "A repository imports",
    `${Todos}/repositories/service.repository.ts`,
    `import "~/modules/todos/server/services/todo.service";`,
  ],
  [
    "A gateway imports",
    "src/modules/chat/server/gateways/repository.ts",
    `import "~/modules/chat/server/repositories/chat.repository";`,
  ],
  [
    "A util imports",
    `${Todos}/utils/gateway.ts`,
    `import "~/modules/chat/server/gateways/ai-chat";`,
  ],
  [
    "imports only lower levels",
    "src/modules/identity/server/services/up.service.ts",
    `import "~/modules/chat/server/services/chat.service";`,
  ],
  [
    "imports only lower levels",
    `${Todos}/services/sideways.service.ts`,
    `import "~/modules/notes/server/services/note.service";`,
  ],
  [
    "imports only lower levels",
    `${Todos}/services/lazy.service.ts`,
    `export const load = () => import("~/modules/mcp/server/services/mcp.service");`,
  ],
  [
    "imports only lower levels",
    "src/modules/brand-new/server/services/a.service.ts",
    `import "~/modules/todos/server/services/todo.service";`,
  ],
  [
    "imports only lower levels",
    "src/modules/identity/domain/up.ts",
    `import "~/modules/chat/domain/chat";`,
  ],
  [
    "imports only lower levels",
    "src/modules/identity/contracts/http/up.ts",
    `import "~/modules/mcp/contracts/http/oauth";`,
  ],
  [
    "imports only lower levels",
    `${TodoScreen}/Sideways.tsx`,
    `import "~/modules/notes/client/components/NoteCard";`,
  ],
  [
    "implements the interface",
    "src/modules/chat/server/gateways/acme.speech.ts",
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
  [
    "Use undefined",
    "src/modules/todos/domain/null.ts",
    "export const a = null;",
  ],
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
    "src/modules/chat/server/gateways/acme.auth.ts",
    `import type { AuthGateway } from "~/modules/identity/server/gateways/auth";\nexport type A = AuthGateway;`,
  ],
  [
    "parses its URL parameters",
    `${Todos}/controllers/web-missing.controller.ts`,
    "export const f = async ({ params }: A) => (await service.get(params.todoId)) === undefined;",
  ],
  [
    "Import the type at the top",
    "src/modules/todos/domain/inline.ts",
    `export type A = import("~/server/production").B;`,
  ],
  [
    "implements the interface",
    `src/modules/cash-flow/server/gateways/google.sheets.ts`,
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
    "parses its URL parameters",
    `${Todos}/controllers/web-raw.controller.ts`,
    "export const f = ({ params }: A) => service.get(params.todoId);",
  ],
  [
    "ends in DTO",
    "src/modules/todos/domain/dto.ts",
    "export type TodoDto = string;",
  ],
  [
    "ends in DTO",
    "src/modules/todos/contracts/http/schema.ts",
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
    `import "~/modules/todos/server/services/todo.service";`,
  ],
  [
    "never reach production code",
    `${TodoApp}/repositories/ApiMock.ts`,
    `import "~/client/mock/db";`,
  ],
  [
    "never reach production code",
    `${TodoApp}/services/DoubleService.ts`,
    `import "~/modules/todos/client/app/repositories/TestTodoRepository";`,
  ],
  [
    "never reach production code",
    "src/client/shared/container/app.ts",
    `import "~/modules/todos/client/app/repositories/TestTodoRepository";`,
  ],
  ["free of React", `${TodoApp}/services/ReactService.ts`, `import "react";`],
  [
    "from get()",
    `${TodoApp}/services/StoreService.ts`,
    `import { useApp } from "~/client/shared/stores/app";\nexport const { getState } = useApp;`,
  ],
  [
    "container picks the adapter",
    `${TodoApp}/services/AdapterService.ts`,
    `import "~/modules/todos/client/app/repositories/ApiTodoRepository";`,
  ],
  [
    "acts through useApp",
    `${TodoScreen}/Repository.tsx`,
    `import "~/modules/todos/client/app/repositories/ITodoRepository";`,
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
    `${Todos}/controllers`,
    `${TodoApp}/services`,
    "src/client/mock",
    "src/client/routes",
  ].map((folder): [string, string, string[]] => [
    "Use ~/ across",
    folder,
    ["../b"],
  ]),
  ["never reach production code", "src", ["~/client/mock/db"]],
  ["never reach production code", "src/client/libs", ["~/client/mock/db"]],
  ["never reach production code", TodoScreen, ["~/client/mock/db"]],
  ["never reach production code", "src/client/shared/container", ["./dev"]],
  [
    "never reach production code",
    `${TodoApp}/repositories`,
    ["./TestTodoRepository"],
  ],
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
      "~/modules/todos/client/routes/todo",
      "~/client/shared/components/ListEmptyState",
      "~/modules/todos/client/screens/TodoScreen",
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
    ["node:crypto", "node:fs/promises", "pg", "postgres"],
  ],
  [
    "Depend on the gateway interface",
    `${Todos}/repositories`,
    ["~/modules/chat/server/gateways/pi.ai-chat"],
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
  [
    "src/modules/todos/domain/picked.ts",
    `export type Named = Pick<Todo, "id" | "name">;`,
  ],
  ["src/modules/todos/domain/fine.ts", `export const a = undefined;`],
  [
    `${Todos}/services/fine.service.ts`,
    `import "~/modules/chat/server/services/chat.service";\nimport "~/modules/chat/server/gateways/ai-chat";\nimport "./other.service";`,
  ],
  [
    "src/modules/mcp/server/services/fine.service.ts",
    `import "~/modules/todos/server/services/todo.service";`,
  ],
  [
    "src/modules/chat/server/gateways/acme.ai-chat.ts",
    `import type { AiChatGateway } from "./ai-chat";\nexport type A = AiChatGateway;`,
  ],
  [
    `${Todos}/controllers/web-handled.controller.ts`,
    "export const f = handle(todoEndpoints.get, async ({ params }) => service.get(params.todoId));",
  ],
  [
    "src/modules/chat/server/gateways/acme.voice.ts",
    `import type { Voice } from "./voice";\nexport type A = Voice;`,
  ],
  [
    `${TodoApp}/services/TypedService.ts`,
    `import type { ServiceCreator } from "~/client/shared/stores/app";\nexport type A = ServiceCreator<string>;`,
  ],
  [
    `${TodoApp}/services/HelperService.ts`,
    "export const createA: ServiceCreator<A> = (set) => {\n  const requests = { latest: 0 };\n  return {\n    next(ids) {\n      return ids.map((id) => _next(set, requests, id));\n    },\n  };\n};\n\nfunction _next(set: SetOwn, requests: Requests, id: string) {\n  set({ id, latest: ++requests.latest });\n}",
  ],
  [
    `${Todos}/services/lexical.service.ts`,
    "export class A {\n  run() {\n    return this.gateway.open({ onRead: () => this.read() });\n  }\n}",
  ],
  [
    `${Todos}/controllers/web-parsed.controller.ts`,
    "export function f({ params }: A) { return service.get(z.uuid().parse(params.todoId)); }",
  ],
  [
    `${TodoApp}/repositories/TestFineRepository.ts`,
    `import "~/client/mock/db";`,
  ],
  [
    "src/modules/todos/domain/augmented.ts",
    `export type A = B & { c: string };\ndeclare module "zod" {\n  interface Register { a: string }\n}\ndeclare global {\n  interface Window { b: string }\n}`,
  ],
  [
    "tests/client/todos/Fine.test.tsx",
    `await expect(save()).rejects.toThrow();\ncontainer.querySelector("[data-index='1.5']");`,
  ],
  [
    `${Todos}/repositories/fine.repository.ts`,
    "type DbTodo = { id: string };\nexport class TodoRepository {\n  toId(row: DbTodo) { return row.id; }\n}",
  ],
  [
    `${TodoApp}/services/LoadingService.ts`,
    "export const createA: ServiceCreator<A> = (set, get) => ({\n  async load() {\n    const { todoId } = get();\n    try {\n      set({ isTodosLoading: true });\n      await _read(todoId);\n    } finally {\n      set({ isTodosLoading: false });\n    }\n  },\n});\n\nasync function _read(todoId: string) {\n  return todoId;\n}",
  ],
  [
    `${TodoScreen}/Ordered.tsx`,
    "export function A({ isShown }: P) {\n  const load = useApp((state) => state.loadTodos);\n  const width = isShown ? 1 : undefined;\n\n  function onSave() {\n    const next = 1;\n    return next;\n  }\n\n  useEffect(() => {\n    const timer = setTimeout(load, 1);\n    return () => clearTimeout(timer);\n  }, []);\n\n  return (\n    <div tabIndex={width}>\n      {isShown && <Button onClick={onSave} />}\n    </div>\n  );\n}",
  ],
  [
    `${Todos}/services/given-clock.service.ts`,
    `import "./todo.service";\nexport function f(at: Date) { return new Date(at.getTime() + 1); }`,
  ],
  [
    "src/modules/todos/client/routes/todo.tsx",
    `import "~/modules/todos/client/screens/TodoScreen";`,
  ],
  [
    "src/modules/chat/client/screens/ChatScreen/Row.tsx",
    "export const Row = memo(function Row() {\n  return <p />;\n});",
  ],
  [
    "src/client/shared/container/dev.ts",
    `import "~/modules/todos/client/app/repositories/TestTodoRepository";`,
  ],
  [
    "src/modules/home/client/screens/HomeScreen/index.tsx",
    `import "~/modules/todos/client/parsers/TodoSearch";`,
  ],
  [
    `${TodoScreen}/Fine.tsx`,
    `import { useApp } from "~/client/shared/stores/app";\nexport function A() { return <p className="bg-primary text-primary-foreground border-brand/25">{useApp((state) => state.todos).length}</p>; }`,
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
});
