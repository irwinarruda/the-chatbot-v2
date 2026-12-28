/// <reference types="vite/client" />
import { z } from "zod";
import type { Endpoint } from "~/shared/contracts/http/endpoint";

const contracts = import.meta.glob<Record<string, Record<string, Endpoint>>>(
  "~/modules/*/contracts/http/*-endpoints.ts",
  { eager: true },
);
const controllers = import.meta.glob<string>(
  "~/modules/*/server/controllers/*.controller.ts",
  { eager: true, query: "?raw", import: "default" },
);

const endpoints = Object.values(contracts)
  .flatMap((contract) => Object.entries(contract))
  .flatMap(([table, entries]) =>
    Object.entries(entries).map(([name, endpoint]) => ({
      name: `${table}.${name}`,
      endpoint,
    })),
  );

const served = Object.values(controllers).flatMap((source) => {
  const path = source.match(/createFileRoute\(\s*"([^"]+)"/)?.[1];
  return [
    ...source.matchAll(
      /([A-Z]+): handle(?:WithPhone)?\(\s*(\w+Endpoints\.\w+)/g,
    ),
  ].map(([, method, name]) => ({ name, route: `${method} ${path}` }));
});

describe("HTTP endpoints", () => {
  test.each(endpoints)(
    "$name is served by one controller, at its own method and path",
    ({ name, endpoint }) => {
      expect(served.filter((route) => route.name === name)).toEqual([
        { name, route: `${endpoint.method} ${endpoint.path}` },
      ]);
    },
  );

  test.each(endpoints)(
    "$name parses each parameter of its path",
    ({ endpoint }) => {
      const names = [...endpoint.path.matchAll(/\$(\w+)/g)].map(
        ([, name]) => name,
      );
      const { params = z.object({}) } = endpoint;
      expect(Object.keys((params as z.ZodObject).shape)).toEqual(names);
    },
  );
});
