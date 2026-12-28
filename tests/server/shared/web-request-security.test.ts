import { describe, expect, test } from "vitest";
import { User } from "~/modules/identity/domain/user";
import {
  ForbiddenException,
  PayloadTooLargeException,
  UnauthorizedException,
  UnsupportedMediaTypeException,
} from "~/server/shared/errors/application-errors";
import { requireBearerToken } from "~/server/shared/http/utils/bearer-token";
import { parseJsonRequest } from "~/server/shared/http/utils/json-request";
import {
  deleteWebAuthCookie,
  getWebAuthToken,
  setWebAuthCookie,
} from "~/server/shared/http/utils/web-auth-cookie";
import { enforceWebRequestSecurity } from "~/server/shared/http/utils/web-request-security";
import {
  requiresWebAuthentication,
  requireWebUser,
} from "~/server/shared/http/utils/web-user";
import { ValidationException } from "~/shared/domain/domain-errors";

describe("web request security", () => {
  test("new web API routes require authentication by default", () => {
    expect(requiresWebAuthentication("/api/v1/status")).toBe(false);
    expect(requiresWebAuthentication("/api/v1/web/auth/login")).toBe(false);
    expect(requiresWebAuthentication("/api/v1/web/auth/logout")).toBe(false);
    expect(requiresWebAuthentication("/api/v1/web/auth/redirect")).toBe(false);
    expect(requiresWebAuthentication("/api/v1/web/auth/me")).toBe(true);
    expect(requiresWebAuthentication("/api/v1/web/notes")).toBe(true);
    expect(requiresWebAuthentication("/api/v1/web/notes/refine")).toBe(true);
    expect(requiresWebAuthentication("/api/v1/web/artifacts")).toBe(true);
    expect(requiresWebAuthentication("/api/v1/artifacts")).toBe(false);
    expect(requiresWebAuthentication("/api/v1/web/future-route")).toBe(true);
  });

  test("same-origin unsafe requests are accepted", () => {
    const request = new Request("https://app.example.com/api/v1/web/todos", {
      method: "POST",
      headers: {
        Origin: "https://app.example.com",
        Referer: "https://app.example.com/todo",
        "Sec-Fetch-Site": "same-origin",
      },
    });

    expect(() =>
      enforceWebRequestSecurity(request, "/api/v1/web/todos"),
    ).not.toThrow();
  });

  test("cross-site and originless unsafe requests are rejected", () => {
    const originless = new Request("https://app.example.com/api/v1/web/todos", {
      method: "POST",
    });
    const wrongOrigin = new Request(
      "https://app.example.com/api/v1/web/todos",
      {
        method: "POST",
        headers: { Origin: "https://attacker.example" },
      },
    );
    const crossSite = new Request("https://app.example.com/api/v1/web/todos", {
      method: "POST",
      headers: {
        Origin: "https://app.example.com",
        "Sec-Fetch-Site": "cross-site",
      },
    });
    const wrongReferer = new Request(
      "https://app.example.com/api/v1/web/todos",
      {
        method: "POST",
        headers: {
          Origin: "https://app.example.com",
          Referer: "https://attacker.example/form",
        },
      },
    );

    expect(() =>
      enforceWebRequestSecurity(originless, "/api/v1/web/todos"),
    ).toThrow(ForbiddenException);
    expect(() =>
      enforceWebRequestSecurity(wrongOrigin, "/api/v1/web/todos"),
    ).toThrow(ForbiddenException);
    expect(() =>
      enforceWebRequestSecurity(crossSite, "/api/v1/web/todos"),
    ).toThrow(ForbiddenException);
    expect(() =>
      enforceWebRequestSecurity(wrongReferer, "/api/v1/web/todos"),
    ).toThrow(ForbiddenException);
  });

  test("the routed path decides, however the URL spells it", () => {
    const encoded = new Request("https://app.example.com/api/v1/%77eb/todos", {
      method: "POST",
      headers: { Origin: "https://attacker.example" },
    });

    expect(() =>
      enforceWebRequestSecurity(encoded, "/api/v1/web/todos"),
    ).toThrow(ForbiddenException);
  });

  test("safe methods and non-web routes do not require browser origin proof", () => {
    const safeWebRequest = new Request(
      "https://app.example.com/api/v1/web/todos",
    );
    const otherApiRequest = new Request(
      "https://app.example.com/api/v1/whatsapp/webhook",
      { method: "POST" },
    );

    expect(() =>
      enforceWebRequestSecurity(safeWebRequest, "/api/v1/web/todos"),
    ).not.toThrow();
    expect(() =>
      enforceWebRequestSecurity(otherApiRequest, "/api/v1/whatsapp/webhook"),
    ).not.toThrow();
  });
});

describe("the signed-in web user", () => {
  test("is the one the middleware put in the context", () => {
    const webUser = new User("Ana", undefined, "ana@example.com");
    expect(requireWebUser({ webUser })).toBe(webUser);
  });

  test("is required, so a request the middleware skipped gets a 401", () => {
    expect(() => requireWebUser({})).toThrow(UnauthorizedException);
    expect(() => requireWebUser({ webUser: new User("Ana") })).toThrow(
      UnauthorizedException,
    );
  });
});

describe("bearer authentication", () => {
  test("accepts a single bearer credential without changing it", () => {
    const request = new Request("https://app.example.com/api/v1/artifacts", {
      headers: { Authorization: "Bearer tca_example-secret" },
    });

    expect(requireBearerToken(request)).toBe("tca_example-secret");
  });

  test("rejects missing and malformed credentials", () => {
    const missing = new Request("https://app.example.com/api/v1/artifacts");
    const basic = new Request("https://app.example.com/api/v1/artifacts", {
      headers: { Authorization: "Basic value" },
    });

    expect(() => requireBearerToken(missing)).toThrow();
    expect(() => requireBearerToken(basic)).toThrow();
  });
});

describe("web JSON requests", () => {
  test("application/json with parameters is parsed", async () => {
    const request = new Request("https://app.example.com/api/v1/web/todos", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ name: "Secure request" }),
    });

    await expect(parseJsonRequest(request)).resolves.toEqual({
      name: "Secure request",
    });
  });

  test("non-JSON and malformed JSON requests are rejected", async () => {
    const textRequest = new Request(
      "https://app.example.com/api/v1/web/todos",
      {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify({ name: "Forged request" }),
      },
    );
    const malformedRequest = new Request(
      "https://app.example.com/api/v1/web/todos",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{",
      },
    );
    const formRequest = new Request(
      "https://app.example.com/api/v1/web/todos",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: "name=Forged+request",
      },
    );
    const missingContentTypeRequest = new Request(
      "https://app.example.com/api/v1/web/todos",
      { method: "POST" },
    );

    await expect(parseJsonRequest(textRequest)).rejects.toBeInstanceOf(
      UnsupportedMediaTypeException,
    );
    await expect(parseJsonRequest(formRequest)).rejects.toBeInstanceOf(
      UnsupportedMediaTypeException,
    );
    await expect(
      parseJsonRequest(missingContentTypeRequest),
    ).rejects.toBeInstanceOf(UnsupportedMediaTypeException);
    await expect(parseJsonRequest(malformedRequest)).rejects.toBeInstanceOf(
      ValidationException,
    );
  });

  test("bounded JSON parsing stops oversized request bodies", async () => {
    const request = new Request("https://app.example.com/api/v1/artifacts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ html: "a".repeat(64) }),
    });

    await expect(
      parseJsonRequest(request, { maxBytes: 32 }),
    ).rejects.toBeInstanceOf(PayloadTooLargeException);
  });
});

describe("web auth cookie", () => {
  test("HTTPS uses a hardened host-only cookie and ignores the non-prefixed name", () => {
    const request = new Request("https://app.example.com/api/v1/web/auth/me", {
      headers: {
        Cookie:
          "web_auth_token=local-name; __Host-web_auth_token=current-session",
      },
    });
    const headers = new Headers();

    setWebAuthCookie(headers, request, "new-session");

    const setCookie = headers.get("set-cookie") ?? "";
    expect(getWebAuthToken(request)).toBe("current-session");
    expect(setCookie).toContain("__Host-web_auth_token=new-session");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("Secure");
    expect(setCookie).toContain("Path=/");
    expect(setCookie).toContain("SameSite=Lax");
    expect(setCookie).not.toContain("SameSite=None");
    expect(setCookie).not.toContain("Domain=");
  });

  test("HTTP development uses the non-prefixed cookie without Secure", () => {
    const request = new Request("http://localhost:3000/api/v1/web/auth/me", {
      headers: { Cookie: "web_auth_token=local-session" },
    });
    const headers = new Headers();

    setWebAuthCookie(headers, request, "new-local-session");

    const setCookie = headers.get("set-cookie") ?? "";
    expect(getWebAuthToken(request)).toBe("local-session");
    expect(setCookie).toContain("web_auth_token=new-local-session");
    expect(setCookie).not.toContain("__Host-");
    expect(setCookie).not.toContain("Secure");
    expect(setCookie).toContain("SameSite=Lax");
  });

  test("cookie deletion preserves production security attributes", () => {
    const request = new Request(
      "https://app.example.com/api/v1/web/auth/logout",
    );
    const headers = new Headers();

    deleteWebAuthCookie(headers, request);

    const setCookie = headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("__Host-web_auth_token=");
    expect(setCookie).toContain("Max-Age=0");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("Secure");
    expect(setCookie).toContain("Path=/");
    expect(setCookie).toContain("SameSite=Lax");
  });
});
