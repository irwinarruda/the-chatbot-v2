import { describe, expect, test } from "vitest";
import {
  createSecret,
  hashSecret,
} from "~/modules/identity/server/utils/secrets";

describe("secrets", () => {
  test("are URL-safe, carry their prefix and hold 32 random bytes by default", () => {
    expect(createSecret("tca_")).toMatch(/^tca_[A-Za-z0-9_-]{43}$/);
    expect(createSecret("", 16)).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(createSecret()).not.toBe(createSecret());
  });

  test("keep the hash of the secrets that are already stored", () => {
    expect(hashSecret("tca_stored-token").toString("hex")).toBe(
      "f2a125c3ab1498b1faa35f5cb9d9d603f1ee0deba0f6c59ee88af0e61763f182",
    );
  });
});
