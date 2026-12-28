import { createHash, timingSafeEqual } from "node:crypto";

export function isPkceVerifierValid(
  verifier: string,
  challenge: string,
): boolean {
  const computed = Buffer.from(
    createHash("sha256").update(verifier, "ascii").digest("base64url"),
  );
  const expected = Buffer.from(challenge);
  return (
    computed.length === expected.length && timingSafeEqual(computed, expected)
  );
}
