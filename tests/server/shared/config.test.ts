import {
  credentialEncryptionConfigSchema,
  parseOtlpHeaders,
} from "~/server/shared/config/config";

describe("GoogleCredentialEncryptionConfig", () => {
  test("accepts one base64-encoded 32-byte key", () => {
    const result = credentialEncryptionConfigSchema.safeParse({
      key: Buffer.alloc(32, 1).toString("base64"),
    });

    expect(result.success).toBe(true);
  });

  test("rejects missing keys and invalid key lengths", () => {
    const invalidLength = credentialEncryptionConfigSchema.safeParse({
      key: Buffer.alloc(16).toString("base64"),
    });
    const missingKey = credentialEncryptionConfigSchema.safeParse({});

    expect(invalidLength.success).toBe(false);
    expect(missingKey.success).toBe(false);
  });
});

describe("parseOtlpHeaders", () => {
  test("reads the OpenTelemetry key=value list, keeping spaces and equals signs in a value", () => {
    expect(
      parseOtlpHeaders(
        "Authorization=Bearer abc=def, X-Axiom-Dataset=logs,api-key=a%20b",
      ),
    ).toEqual({
      Authorization: "Bearer abc=def",
      "X-Axiom-Dataset": "logs",
      "api-key": "a b",
    });
  });

  test("reads nothing from a missing or malformed value", () => {
    expect(parseOtlpHeaders(undefined)).toEqual({});
    expect(parseOtlpHeaders("no-separator,")).toEqual({});
  });
});
