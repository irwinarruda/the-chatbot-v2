import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";

export interface BundleChunk {
  fileName: string;
  isEntry: boolean;
  source?: string;
  imports: string[];
  dynamicImports: string[];
  modules: Record<string, number>;
}

export type BundleReport = Record<string, BundleChunk[]>;

export function bundleReport(file: string): Plugin {
  const report: BundleReport = {};
  const toRelative = (id: string) => id.replace(`${process.cwd()}/`, "");
  return {
    name: "bundle-report",
    apply: "build",
    generateBundle(_options, bundle) {
      report[this.environment.name] = Object.values(bundle)
        .filter((output) => output.type === "chunk")
        .map((chunk) => ({
          fileName: chunk.fileName,
          isEntry: chunk.isEntry,
          source: chunk.facadeModuleId
            ? toRelative(chunk.facadeModuleId)
            : undefined,
          imports: chunk.imports,
          dynamicImports: chunk.dynamicImports,
          modules: Object.fromEntries(
            Object.entries(chunk.modules).map(([id, module]) => [
              toRelative(id),
              module.renderedLength,
            ]),
          ),
        }));
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, JSON.stringify(report));
    },
  };
}
