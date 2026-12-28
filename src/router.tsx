import { createRouter } from "@tanstack/react-router";
import { bootstrapAppContainer } from "~/client/shared/container/app";
import { useApp } from "~/client/shared/stores/app";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  const { expireSession } = useApp.getState();
  bootstrapAppContainer({ onUnauthorized: expireSession });
  const router = createRouter({
    routeTree,
    caseSensitive: true,
    scrollRestoration: true,
  });
  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
