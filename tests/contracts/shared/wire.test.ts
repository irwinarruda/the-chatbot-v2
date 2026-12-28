import { createHash } from "node:crypto";
import { globSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

function shapeOf(schema: z.ZodType) {
  const shape = (["input", "output"] as const).map((io) =>
    z.toJSONSchema(schema, { io, unrepresentable: "any" }),
  );
  return createHash("sha256")
    .update(JSON.stringify(shape))
    .digest("hex")
    .slice(0, 12);
}

test("keeps the shape of every contract the browser and MCP clients rely on", async () => {
  const modules: Record<string, unknown>[] = await Promise.all(
    globSync("src/{modules/*,shared}/contracts/**/*.ts").map(
      (file) => import(path.resolve(file)),
    ),
  );
  const shapes = modules
    .flatMap((exports) => Object.entries(exports))
    .flatMap(([name, value]) =>
      value instanceof z.ZodType ? [[name, shapeOf(value)]] : [],
    );

  expect(Object.fromEntries(shapes)).toMatchSnapshot();
});
