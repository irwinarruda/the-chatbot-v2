import { ForbiddenException } from "~/server/shared/errors/application-errors";

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function enforceWebRequestSecurity(
  request: Request,
  routedPathname: string,
): void {
  if (!routedPathname.startsWith("/api/v1/web/")) return;
  if (!UNSAFE_METHODS.has(request.method.toUpperCase())) return;

  const { origin } = new URL(request.url);
  if (parseOrigin(request.headers.get("origin")) !== origin) {
    throw createCrossSiteRequestError();
  }

  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite?.toLowerCase() === "cross-site") {
    throw createCrossSiteRequestError();
  }

  const referer = request.headers.get("referer");
  if (referer && parseOrigin(referer) !== origin) {
    throw createCrossSiteRequestError();
  }
}

function parseOrigin(value: string | null): string | undefined {
  if (!value) return undefined;
  try {
    return new URL(value).origin;
  } catch {
    return undefined;
  }
}

function createCrossSiteRequestError(): ForbiddenException {
  return new ForbiddenException(
    "Cross-site web requests are not allowed.",
    "Retry the action from this application.",
  );
}
