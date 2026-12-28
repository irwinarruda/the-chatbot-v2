export interface SizeBudget {
  name: string;
  baseline: number;
  headroom: number;
  protects: string;
}

export interface PackageBoundary {
  name: string;
  limit: string;
  forbidden: RegExp;
  protects: string;
  fix: string;
}

export const SizeBudgets = {
  "client-entry-js": {
    name: "JS every page loads",
    baseline: 836_256,
    headroom: 0.05,
    protects: "The first load of every page, signed in or not",
  },
  "client-page-js": {
    name: "JS of the heaviest page",
    baseline: 1_172_738,
    headroom: 0.05,
    protects: "Opening a section by its URL",
  },
  "client-largest-chunk": {
    name: "Largest JS file",
    baseline: 1_058_824,
    headroom: 0.05,
    protects: "Opening the note editor, the largest file today",
  },
  "client-total-js": {
    name: "All client JS",
    baseline: 3_791_972,
    headroom: 0.05,
    protects: "Growth that hides in files loaded on demand",
  },
  "client-css": {
    name: "All CSS",
    baseline: 196_673,
    headroom: 0.05,
    protects: "The stylesheet that blocks the first paint",
  },
  "server-boot-js": {
    name: "Server code loaded before the first answer",
    baseline: 12_659_093,
    headroom: 0.05,
    protects: "#61: a cold server start",
  },
  "server-total-js": {
    name: "All bundled server code",
    baseline: 16_182_336,
    headroom: 0.05,
    protects: "#61: the size of the deployed function",
  },
  "server-node-modules": {
    name: "Packages copied beside the server",
    baseline: 10_525_480,
    headroom: 0.1,
    protects: "The size of the deployed function (jsdom and what it needs)",
  },
} satisfies Record<string, SizeBudget>;

export type SizeBudgetId = keyof typeof SizeBudgets;

export const PackageBoundaries = {
  "client-server-code": {
    name: "Server-only code in the browser",
    limit: "none",
    forbidden:
      /^(src\/modules\/[^/]+\/server\/|src\/server\/(?!shared\/http\/(middleware|functions)\/)|(@aws-sdk|@smithy|@googleapis|@opentelemetry|@earendil-works|@anthropic-ai|@google|@vercel|@shikijs)\/|(googleapis|googleapis-common|google-auth-library|openai|postgres|pg|node-pg-migrate|jsdom|css-tree|dompurify|jose|crypto-js|marked|nitro)$)/,
    protects: "Client size, and server rules staying on the server",
    fix: "Follow the import from the client file that reaches it, and move the shared part to the module's domain or contracts.",
  },
  "production-demo-code": {
    name: "Demo data and test doubles in the built app",
    limit: "none",
    forbidden:
      /^src\/(client\/(mock\/|shared\/container\/dev\.ts$)|modules\/[^/]+\/client\/app\/(repositories|gateways)\/Test|(.+\/)?gateways\/(fixed|memory|scripted|test)\.)/,
    protects: "Users seeing their own data, never the demo's",
    fix: "Only dev:mock and tests wire a double. Import the port, and let the container or server/production.ts pick the adapter.",
  },
  "client-editor-on-demand": {
    name: "Note editor code in a page's first load",
    limit: "none",
    forbidden: /^((@mdxeditor|@codemirror|@lexical)\/|(codemirror|lexical)$)/,
    protects: "Every page but an open note, which loads the editor on demand",
    fix: 'Import the editor only through import("./MarkdownNoteEditor.client").',
  },
  "server-google-clients": {
    name: "Google API clients on the server",
    limit: "only oauth2 and sheets",
    forbidden: /^(googleapis|@googleapis\/(?!(oauth2|sheets)$).+)$/,
    protects: "#61: googleapis took half of a cold start",
    fix: "Use the package of the one API. A new one is a decision: allow it in PackageBoundaries.",
  },
  "server-compiler-on-demand": {
    name: "Artifact compiler loaded at server start",
    limit: "none",
    forbidden: /^(jsdom|dompurify|@shikijs\/.+)$/,
    protects: "A cold server start: only publishing an artifact needs it",
    fix: "Reach artifact-html-compiler only through import() in the artifact service.",
  },
} satisfies Record<string, PackageBoundary>;

export type PackageBoundaryId = keyof typeof PackageBoundaries;
