import {
  isLoopbackHost,
  isTrustedRedirectHost,
} from "~/modules/mcp/domain/oauth-connection";

describe("where an approval may go without a warning", () => {
  test.each([
    "claude.ai",
    "claude.com",
    "chatgpt.com",
    "grok.com",
    "cursor.com",
    "www.cursor.com",
    "localhost",
    "localhost:8787",
    "127.0.0.1:33418",
    "[::1]:33418",
  ])("%s is recognized", (host) => {
    expect(isTrustedRedirectHost(host)).toBe(true);
  });

  test.each([
    "claude.ai.attacker.example",
    "attacker-claude.ai",
    "pages.claude.ai",
    "claude.ai:8443",
    "xn--clude-3ve.ai",
    "localhost.attacker.example",
    "127.0.0.1.attacker.example",
    "127.0.0.2",
    "localhost:attacker.example",
    "",
  ])("%s is not", (host) => {
    expect(isTrustedRedirectHost(host)).toBe(false);
  });

  test("a trusted website is not this computer", () => {
    expect(isLoopbackHost("claude.ai")).toBe(false);
  });
});
