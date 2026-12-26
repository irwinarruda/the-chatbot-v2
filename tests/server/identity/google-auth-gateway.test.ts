import { auth } from "@googleapis/oauth2";
import { afterEach, describe, expect, test, vi } from "vitest";
import { GoogleAuthGateway } from "~/server/modules/identity/gateways/google.auth";

describe("GoogleAuthGateway", () => {
  afterEach(() => vi.restoreAllMocks());

  test("keeps each user's refresh token when two refreshes overlap", async () => {
    const transporter = Object.getPrototypeOf(new auth.OAuth2().transporter);
    vi.spyOn(transporter, "request").mockImplementation(async (options) => {
      const { data } = options as { data: URLSearchParams };
      return {
        data: {
          access_token: `new-access-${data.get("refresh_token")}`,
          expires_in: 3600,
        },
      };
    });
    const gateway = new GoogleAuthGateway({
      clientId: "client",
      secretClientKey: "secret",
      redirectUri: "http://localhost/callback",
      loginUri: "http://localhost/login",
    } as ConstructorParameters<typeof GoogleAuthGateway>[0]);

    const [first, second] = await Promise.all([
      gateway.refreshToken("old-access-a", "a"),
      gateway.refreshToken("old-access-b", "b"),
    ]);

    expect(first).toMatchObject({
      accessToken: "new-access-a",
      refreshToken: "a",
    });
    expect(second).toMatchObject({
      accessToken: "new-access-b",
      refreshToken: "b",
    });
  });
});
