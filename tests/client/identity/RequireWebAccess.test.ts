/// <reference types="vite/client" />
import { useApp } from "~/client/shared/stores/app";
import { requireWebAccess } from "~/modules/identity/client/routes/requireWebAccess";
import {
  OAUTH_CONSENT_PAGE_PATH,
  WEB_LOGIN_PATHS,
} from "~/modules/identity/contracts/http/web-login-navigation";

const pages = import.meta.glob<string>("~/modules/*/client/routes/**/*.tsx", {
  eager: true,
  query: "?raw",
  import: "default",
});

function signIn(isSignedIn: boolean) {
  useApp.setState({ hasWebAccess: async () => isSignedIn });
}

describe("requireWebAccess", () => {
  test("a signed-in user stays on the page", async () => {
    signIn(true);

    await expect(
      requireWebAccess({ location: { href: "/notes" } }),
    ).resolves.toBeUndefined();
  });

  test("a signed-out user goes to the login page and comes back after it", async () => {
    signIn(false);

    await expect(
      requireWebAccess({ location: { href: "/todo?status=all" } }),
    ).rejects.toMatchObject({
      options: { to: "/login", search: { redirect: "/todo?status=all" } },
    });
  });

  test("every private page has the guard", () => {
    const guarded = Object.values(pages)
      .filter((source) => source.includes("beforeLoad: requireWebAccess"))
      .map((source) => source.match(/createFileRoute\("([^"]+?)\/?"\)/)?.[1]);

    expect(guarded.toSorted()).toEqual(
      [
        ...WEB_LOGIN_PATHS,
        OAUTH_CONSENT_PAGE_PATH,
        "/cash-flow/connect",
      ].toSorted(),
    );
  });
});
