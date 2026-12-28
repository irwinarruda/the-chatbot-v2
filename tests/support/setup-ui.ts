import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { bootstrapAppContainer } from "~/client/shared/container/app";
import { useApp } from "~/client/shared/stores/app";

beforeEach(() => {
  const { expireSession } = useApp.getState();
  bootstrapAppContainer({ onUnauthorized: expireSession });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
