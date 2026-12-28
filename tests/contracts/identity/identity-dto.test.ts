import { describe, expect, test } from "vitest";
import { CurrentUserResponseDTO } from "~/modules/identity/contracts/http/identity";
import { User } from "~/modules/identity/domain/user";

describe("Identity contracts", () => {
  test("serialized API users are mapped to the client contract", () => {
    const user = new User("Irwin", "5511999999999", "irwin@example.com");
    const response = CurrentUserResponseDTO.parse(user.toJSON());
    const wireResponse = JSON.parse(JSON.stringify(response));

    expect(wireResponse).toMatchObject({ phoneNumber: user.phoneNumber });
    expect(CurrentUserResponseDTO.parse(wireResponse)).toEqual(response);
  });
});

describe("current user wire payload", () => {
  test("describes someone who signed up without a phone number", () => {
    const user = new User("Ana", undefined, "ana@example.com");
    const wire = JSON.parse(
      JSON.stringify(CurrentUserResponseDTO.parse(user.toJSON())),
    );

    expect(wire).not.toHaveProperty("phoneNumber");
    expect(CurrentUserResponseDTO.parse(wire)).toEqual({
      id: user.id,
      name: "Ana",
      email: "ana@example.com",
    });
  });

  test("parses current user payloads into the shared user shape", () => {
    const user = CurrentUserResponseDTO.parse({
      id: "00000000-0000-4000-8000-000000000002",
      name: "Irwin",
      email: undefined,
      phoneNumber: "5511999999999",
    });

    expect(user).toEqual({
      id: "00000000-0000-4000-8000-000000000002",
      name: "Irwin",
      email: undefined,
      phoneNumber: "5511999999999",
    });
  });
});
