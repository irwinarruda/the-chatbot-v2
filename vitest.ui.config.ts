import babel from "@rolldown/plugin-babel";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // The compiler decides what a render recomputes, so tests need it as well.
  plugins: [react(), babel({ presets: [reactCompilerPreset()] })],
  resolve: { tsconfigPaths: true },
  test: {
    environment: "jsdom",
    fileParallelism: false,
    globals: true,
    include: ["tests/client/**/*.test.tsx"],
    setupFiles: ["tests/support/setup-ui.ts"],
  },
});
