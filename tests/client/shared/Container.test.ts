import { describe, expect, test, vi } from "vitest";
import { container } from "~/client/shared/container";
import { bootstrapAppContainer } from "~/client/shared/container/app";
import { bootstrapDevContainer } from "~/client/shared/container/dev";

function registeredKeys(bootstrap: () => void) {
  const register = vi.spyOn(container, "register");
  bootstrap();
  const keys = register.mock.calls.map(([key]) => key).sort();
  register.mockRestore();
  return keys;
}

describe("container", () => {
  test("mock mode registers every port the app registers", () => {
    expect(registeredKeys(() => bootstrapDevContainer(() => "/"))).toEqual(
      registeredKeys(() => bootstrapAppContainer({ onUnauthorized: vi.fn() })),
    );
  });

  test("names the port that was never registered", async () => {
    const { createContainer } = await import("~/client/libs/container");
    expect(() => createContainer().get("ITodoRepository")).toThrow(
      'No registration found for "ITodoRepository".',
    );
  });
});
