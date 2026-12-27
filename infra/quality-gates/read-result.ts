import { existsSync, readFileSync } from "node:fs";

export function readResult<T>(file: string, parse: (content: unknown) => T) {
  try {
    if (!existsSync(file)) return undefined;
    return parse(JSON.parse(readFileSync(file, "utf8")));
  } catch (error) {
    console.error(`${file} cannot be read, so it counts as missing.`, error);
    return undefined;
  }
}
