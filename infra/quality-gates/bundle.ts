import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import type { BundleChunk, BundleReport } from "../../plugins/bundle-report";
import type { PackageBoundaryId, SizeBudgetId } from "./budgets";

export interface SizeMeasurement {
  bytes: number;
  subject?: string;
  packages?: Record<string, number>;
}

export interface BundleMeasurements {
  sizes: Record<SizeBudgetId, SizeMeasurement>;
  packages: Record<PackageBoundaryId, string[]>;
}

interface Page {
  route: string;
  chunks: BundleChunk[];
}

const PageSource =
  /^src\/(?:modules\/[^/]+\/)?client\/routes\/(.+)\.tsx\?tsr-split=component$/;
const AppStartFiles = ["router", "start"];

export function measureBundle(
  report: BundleReport,
  outputDirectory: string,
): BundleMeasurements {
  const client = chunksOf(report, "client");
  const server = chunksOf(report, "nitro");
  const publicDirectory = path.join(outputDirectory, "public");
  const serverDirectory = path.join(outputDirectory, "server");
  const weighIn = (directory: string) => (chunks: BundleChunk[]) => ({
    bytes: sum(
      chunks.map(({ fileName }) => sizeOf(path.join(directory, fileName))),
    ),
    packages: packageSizes(chunks),
  });
  const weighClient = weighIn(publicDirectory);
  const weighServer = weighIn(serverDirectory);

  const entry = loadedTogether(client, entriesOf(client, "client"));
  const pages = readPages(client, entry.chunks);
  const heaviestPage = largest(pages, ({ route, chunks }) => ({
    ...weighClient(chunks),
    subject: `/${route}`,
  }));
  const largestChunk = largest(client, (chunk) => ({
    ...weighClient([chunk]),
    subject: path.basename(chunk.fileName).replace(/-[\w-]{8}\.js$/, ""),
  }));
  const stylesheets = listFiles(publicDirectory).filter((file) =>
    file.endsWith(".css"),
  );
  const start = loadedAtServerStart(server);
  const nodeModules = measureNodeModules(serverDirectory);

  return {
    sizes: {
      "client-entry-js": weighClient(entry.chunks),
      "client-page-js": heaviestPage,
      "client-largest-chunk": largestChunk,
      "client-total-js": weighClient(client),
      "client-css": { bytes: sum(stylesheets.map(sizeOf)) },
      "server-boot-js": weighServer(start.chunks),
      "server-total-js": weighServer(server),
      "server-node-modules": nodeModules,
    },
    packages: {
      "client-server-code": packagesOf(client),
      "production-demo-code": packagesOf([...client, ...server]),
      "client-editor-on-demand": packagesOf(
        pages.flatMap(({ chunks }) => chunks),
      ),
      "server-google-clients": [
        ...packagesOf(server),
        ...Object.keys(nodeModules.packages),
      ],
      "server-compiler-on-demand": [
        ...packagesOf(start.chunks),
        ...start.external,
      ],
    },
  };
}

function chunksOf(report: BundleReport, environment: string) {
  const chunks = report[environment];
  if (!chunks?.length) {
    throw new Error(
      `The build recorded no "${environment}" output. Run "bun run build" first; if Vite renamed the environment, update infra/quality-gates/bundle.ts.`,
    );
  }
  return chunks;
}

function entriesOf(chunks: BundleChunk[], environment: string) {
  const entries = chunks.filter(({ isEntry }) => isEntry);
  if (entries.length === 0) {
    throw new Error(`The "${environment}" output has no entry file.`);
  }
  return entries;
}

function loadedTogether(
  all: BundleChunk[],
  roots: BundleChunk[],
  dynamicDepth = 0,
) {
  const byName = new Map(all.map((chunk) => [chunk.fileName, chunk]));
  const visited = new Set<string>();
  const visit = (fileName: string) => {
    if (visited.has(fileName)) return;
    visited.add(fileName);
    byName.get(fileName)?.imports.forEach(visit);
  };
  for (const { fileName } of roots) visit(fileName);
  for (let depth = 0; depth < dynamicDepth; depth++) {
    for (const fileName of [...visited]) {
      byName.get(fileName)?.dynamicImports.forEach(visit);
    }
  }
  return {
    chunks: all.filter(({ fileName }) => visited.has(fileName)),
    external: [...visited].filter((fileName) => !byName.has(fileName)),
  };
}

function loadedAtServerStart(server: BundleChunk[]) {
  const entries = entriesOf(server, "nitro");
  const appFiles = AppStartFiles.map((name) => {
    const built = new RegExp(`/ssr/assets/${name}-[\\w-]{8}\\.js$`);
    return server.find(({ source }) => built.test(source ?? ""));
  });
  for (let depth = 0; depth < server.length; depth++) {
    const start = loadedTogether(server, entries, depth);
    if (appFiles.every((file) => file && start.chunks.includes(file))) {
      return start;
    }
  }
  throw new Error(
    `The server entry never loads the app's ${AppStartFiles.join(" and ")} files. If Nitro or TanStack Start changed how the server starts, update AppStartFiles in infra/quality-gates/bundle.ts.`,
  );
}

function readPages(client: BundleChunk[], entry: BundleChunk[]): Page[] {
  const routes = new Map(
    client.flatMap((chunk) => {
      const route = PageSource.exec(chunk.source ?? "")?.[1];
      return route ? [[route, chunk] as const] : [];
    }),
  );
  if (routes.size === 0) {
    throw new Error(
      "The client output has no page. If TanStack Start changed how it splits routes, update PageSource in infra/quality-gates/bundle.ts.",
    );
  }
  return [...routes.keys()].map((route) => {
    const layouts = [...routes.keys()].filter((parent) =>
      route.startsWith(`${parent}/`),
    );
    const roots = [route, ...layouts].flatMap((name) => routes.get(name) ?? []);
    return {
      route,
      chunks: loadedTogether(client, [...entry, ...roots]).chunks,
    };
  });
}

function largest<T>(items: T[], measure: (item: T) => SizeMeasurement) {
  return items
    .map(measure)
    .reduce((heaviest, item) =>
      item.bytes > heaviest.bytes ? item : heaviest,
    );
}

function measureNodeModules(serverDirectory: string) {
  const directory = path.join(serverDirectory, "node_modules");
  const packages: Record<string, number> = {};
  for (const file of listFiles(directory)) {
    const name = packageOf(file);
    packages[name] = (packages[name] ?? 0) + sizeOf(file);
  }
  return { bytes: sum(Object.values(packages)), packages };
}

function packageSizes(chunks: BundleChunk[]) {
  const sizes: Record<string, number> = {};
  for (const { modules } of chunks) {
    for (const [id, size] of Object.entries(modules)) {
      const name = packageOf(id);
      sizes[name] = (sizes[name] ?? 0) + size;
    }
  }
  return sizes;
}

function packagesOf(chunks: BundleChunk[]) {
  return Object.keys(packageSizes(chunks));
}

function packageOf(id: string) {
  const [file] = id.split("?");
  const inside = file.split("node_modules/").at(-1) ?? file;
  if (inside === file) return file;
  if (inside.startsWith(".nitro/")) return path.basename(inside);
  const traced = inside.replace(/^\.nf3\//, "");
  return traced
    .split("/")
    .slice(0, traced.startsWith("@") ? 2 : 1)
    .join("/")
    .replace(/(?<=.)@[^/]*$/, "");
}

function listFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const location = path.join(directory, entry.name);
    if (entry.isDirectory()) return listFiles(location);
    return entry.isFile() ? [location] : [];
  });
}

function sizeOf(file: string) {
  return statSync(file).size;
}

function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0);
}
