export const MAX_CONNECTION_DAYS = 90;

const TRUSTED_REDIRECT_HOSTS = new Set([
  "claude.ai",
  "claude.com",
  "chatgpt.com",
  "grok.com",
  "cursor.com",
  "www.cursor.com",
]);

export function isTrustedRedirectHost(host: string): boolean {
  return TRUSTED_REDIRECT_HOSTS.has(host) || isLoopbackHost(host);
}

export function isLoopbackHost(host: string): boolean {
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
}
