import { resolve as resolvePath } from "node:path";
import { defineConfig } from "vitest/config";
import { loadModeEnv } from "./plugins/env.ts";

export default defineConfig(({ mode = "test" }) => {
  loadModeEnv(mode);
  return {
    envDir: false,
    resolve: {
      tsconfigPaths: true,
      alias: {
        "#tanstack-router-entry": resolvePath("src/router.tsx"),
        "#tanstack-start-entry": resolvePath("src/start.ts"),
      },
    },
    test: {
      globals: true,
      environment: "node",
      include: ["tests/**/*.test.ts"],
      // Database tests mostly wait on the network, so this does not follow the
      // number of cores.
      maxWorkers: 8,
      server: { deps: { inline: [/@tanstack\/(react-start|start-)/] } },
      hookTimeout: 60_000,
      testTimeout: 60_000,
      coverage: {
        include: [
          "src/{modules/*,shared}/{domain,contracts}/**/*.ts",
          "src/modules/*/server/**/*.ts",
          "src/server/**/*.ts",
        ],
      },
    },
  };
});
