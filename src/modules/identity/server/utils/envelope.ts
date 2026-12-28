import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const algorithm = "aes-256-gcm";
const nonceBytes = 12;

export interface Envelope {
  nonce: string;
  ciphertext: string;
  authenticationTag: string;
}

export function seal(
  key: Buffer,
  plaintext: string,
  associatedData: string,
): Envelope {
  const nonce = randomBytes(nonceBytes);
  const cipher = createCipheriv(algorithm, key, nonce);
  cipher.setAAD(Buffer.from(associatedData, "utf8"));
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  return {
    nonce: nonce.toString("base64"),
    ciphertext: ciphertext.toString("base64"),
    authenticationTag: cipher.getAuthTag().toString("base64"),
  };
}

export function open(
  key: Buffer,
  envelope: Envelope,
  associatedData: string,
): string {
  const nonce = Buffer.from(envelope.nonce, "base64");
  if (nonce.length !== nonceBytes) throw new Error("Invalid envelope nonce");
  const decipher = createDecipheriv(algorithm, key, nonce);
  decipher.setAAD(Buffer.from(associatedData, "utf8"));
  decipher.setAuthTag(Buffer.from(envelope.authenticationTag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(envelope.ciphertext, "base64")),
    decipher.final(),
  ]).toString("utf8");
}
