import { normalizeWebLoginRedirect } from "~/modules/identity/contracts/http/web-login-navigation";

export function normalizeWebLoginSearch(search: Record<string, unknown>) {
  return { redirect: normalizeWebLoginRedirect(search.redirect) };
}
