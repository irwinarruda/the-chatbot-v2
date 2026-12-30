import { deleteCookie, getCookie, isSecureRequest, setCookie } from "./cookie";

const LOCAL_WEB_AUTH_COOKIE_NAME = "web_auth_token";
const SECURE_WEB_AUTH_COOKIE_NAME = "__Host-web_auth_token";
const WEB_AUTH_COOKIE_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

export function getWebAuthToken(request: Request): string | undefined {
  const cookieHeader = request.headers.get("cookie") ?? "";
  return getCookie(cookieHeader, webAuthCookieName(request));
}

export function setWebAuthCookie(
  headers: Headers,
  request: Request,
  token: string,
): void {
  setCookie(headers, webAuthCookieName(request), token, {
    maxAge: WEB_AUTH_COOKIE_MAX_AGE_SECONDS,
    secure: isSecureRequest(request),
  });
}

export function deleteWebAuthCookie(headers: Headers, request: Request): void {
  deleteCookie(headers, webAuthCookieName(request), {
    secure: isSecureRequest(request),
  });
}

function webAuthCookieName(request: Request): string {
  if (isSecureRequest(request)) return SECURE_WEB_AUTH_COOKIE_NAME;
  return LOCAL_WEB_AUTH_COOKIE_NAME;
}
