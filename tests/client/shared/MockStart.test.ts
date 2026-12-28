import { describe, expect, test } from "vitest";
import { isServerPath } from "~/client/mock/start";
import { routes } from "~/routes";

interface RouteNode {
  file?: string;
  path?: string;
  children?: RouteNode[];
}

function routePaths(
  node: RouteNode,
  base = "",
): { file: string; path: string }[] {
  const path = `${base}${node.path ?? ""}`;
  const own = node.file ? [{ file: node.file, path }] : [];
  return own.concat(
    (node.children ?? []).flatMap((child) => routePaths(child, path)),
  );
}

describe("mock start", () => {
  const all = routePaths(routes as RouteNode);

  const controllers = all.filter(({ file }) => /\/server\//.test(file));
  const pages = all.filter(({ file }) => /(^|\/)client\/routes\//.test(file));

  test("knows every route as a controller or a page", () => {
    expect(controllers.length).toBeGreaterThan(0);
    expect(pages.length).toBeGreaterThan(0);
    expect(controllers.length + pages.length).toBe(all.length);
  });

  test("answers every server route without building the backend", () => {
    const missed = controllers
      .filter(({ path }) => !isServerPath(`${path}/`))
      .map(({ path }) => path);
    expect(missed).toEqual([]);
  });

  test("serves every page route", () => {
    const blocked = pages
      .filter(({ path }) => isServerPath(`${path}/`))
      .map(({ path }) => path);
    expect(blocked).toEqual([]);
  });
});
