import { Credential } from "~/modules/identity/domain/credentials";
import { GoogleCredentialEncryptionService } from "~/modules/identity/server/utils/google-credential-encryption";

describe("GoogleCredentialEncryptionService", () => {
  test("round-trips both tokens with nondeterministic ciphertext", () => {
    const service = createService();
    const credential = createCredential();

    const first = service.encrypt(credential);
    const second = service.encrypt(credential);

    expect(first.ciphertext).not.toBe(second.ciphertext);
    expect(first.nonce).not.toBe(second.nonce);
    expect(first.authenticationTag).not.toBe(second.authenticationTag);
    expect(service.decrypt(first, credential.id, credential.idUser)).toEqual({
      accessToken: "access-token",
      refreshToken: "refresh-token",
    });
  });

  test("rejects tampering and a different credential identity", () => {
    const service = createService();
    const credential = createCredential();
    const encrypted = service.encrypt(credential);

    expect(() =>
      service.decrypt(
        {
          ...encrypted,
          ciphertext: Buffer.from("tampered").toString("base64"),
        },
        credential.id,
        credential.idUser,
      ),
    ).toThrow("Stored Google credential could not be decrypted");
    expect(() =>
      service.decrypt(encrypted, credential.id, "another-user"),
    ).toThrow("Stored Google credential could not be decrypted");
  });

  test("opens an envelope stored before the cipher code was shared", () => {
    expect(
      createService().decrypt(
        {
          nonce: "9AZl92t9/DcorHJ+",
          ciphertext:
            "MY9eVsX5OsL0RMrlRgrPklajXiFLTyGkM0VPAamw5pzZReTlyjdIvJqrkQw77mUJBwB4n9fkS7v8q7l9HrjF0zsJkqHr8DSZgVdO",
          authenticationTag: "xTCO/RakDUhiRrHwUN85LA==",
        },
        "7f95aa11-8129-4be6-99cf-c7ef51f06864",
        "c433048b-d626-4e57-b40c-373135661380",
      ),
    ).toEqual({
      accessToken: "stored-access-token",
      refreshToken: "stored-refresh-token",
    });
  });
});

function createService(): GoogleCredentialEncryptionService {
  return new GoogleCredentialEncryptionService(
    Buffer.alloc(32, 1).toString("base64"),
  );
}

function createCredential(): Credential {
  const credential = new Credential();
  credential.idUser = "user-id";
  credential.accessToken = "access-token";
  credential.refreshToken = "refresh-token";
  return credential;
}
