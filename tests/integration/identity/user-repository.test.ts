import { User } from "~/domain/identity/user";
import { UserRepository } from "~/server/modules/identity/repositories/user.repository";
import { GoogleCredentialEncryptionService } from "~/server/modules/identity/utils/google-credential-encryption";
import { Database } from "~/server/shared/database/postgres.database";
import { orquestrator } from "~/tests/support/orchestrator";

describe("UserRepository", () => {
  test("restores a user and the Google credential in one query from every lookup", async () => {
    await orquestrator.clearDatabase();
    const user = new User("Irwin", "5511984444444", "user@example.com");
    user.bsuid = "BR.abc";
    user.createGoogleCredential("access", "refresh", 3600);
    const withoutCredential = new User("Ana", "5511985555555");
    let queries = 0;
    const database = new Database(
      orquestrator.config.database.connectionString,
      { max: 1, debug: () => queries++ },
    );
    try {
      const users = new UserRepository(
        database,
        new GoogleCredentialEncryptionService(
          orquestrator.config.credentialEncryption.key,
        ),
      );
      await users.create(user);
      await users.create(withoutCredential);
      const lookups = [
        () => users.findById(user.id),
        () => users.findByPhoneNumber("5511984444444"),
        () => users.findByBsuid("BR.abc"),
        () => users.findByEmail("User@example.com"),
        () => users.findByChannelAddress("BR.abc"),
        async () => (await users.list()).find(({ id }) => id === user.id),
        () =>
          database.transaction((sql) =>
            users.findByEmail("user@example.com", sql),
          ),
      ];
      for (const lookup of lookups) {
        expect(await lookup()).toEqual(user);
      }
      queries = 0;
      await users.findById(user.id);
      expect(queries).toBe(1);
      expect(await users.findById(withoutCredential.id)).toEqual(
        withoutCredential,
      );
    } finally {
      await database.close();
    }
  });
});
