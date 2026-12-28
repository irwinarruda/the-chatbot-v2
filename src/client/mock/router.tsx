import { createRouter } from "@tanstack/react-router";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { bootstrapDevContainer } from "~/client/shared/container/dev";
import { routeTree } from "~/routeTree.gen";

const currentPath = createIsomorphicFn()
  .server(() => new URL(getRequest().url).pathname)
  .client(() => window.location.pathname);

export function getRouter() {
  bootstrapDevContainer(currentPath);
  const router = createRouter({
    routeTree,
    caseSensitive: true,
    scrollRestoration: true,
  });
  return router;
}
