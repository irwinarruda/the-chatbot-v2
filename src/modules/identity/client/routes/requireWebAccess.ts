import { redirect } from "@tanstack/react-router";
import { useApp } from "~/client/shared/stores/app";
import { normalizeWebLoginRedirect } from "~/modules/identity/contracts/http/web-login-navigation";

export async function requireWebAccess({
  location,
}: {
  location: { href: string };
}) {
  const { hasWebAccess } = useApp.getState();
  if (await hasWebAccess()) return;
  throw redirect({
    to: "/login",
    search: { redirect: normalizeWebLoginRedirect(location.href) },
  });
}
