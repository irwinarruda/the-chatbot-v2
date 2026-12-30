export function getCookie(
  cookieHeader: string,
  name: string,
): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return undefined;
}

export function setCookie(
  headers: Headers,
  name: string,
  value: string,
  options: CookieOptions = {},
): void {
  const parts = [`${name}=${value}`, "HttpOnly", `Path=${options.path ?? "/"}`];
  if (options.maxAge !== undefined) {
    parts.push(`Max-Age=${options.maxAge}`);
  }
  if (options.secure) {
    parts.push("Secure");
  }
  parts.push("SameSite=Lax");
  headers.append("Set-Cookie", parts.join("; "));
}

export function deleteCookie(
  headers: Headers,
  name: string,
  options?: CookieOptions,
): void {
  setCookie(headers, name, "", { ...options, maxAge: 0 });
}

export type CookieOptions = {
  path?: string;
  maxAge?: number;
  secure?: boolean;
};

export function isSecureRequest(request: Request): boolean {
  return new URL(request.url).protocol === "https:";
}
