import { createFileRoute, redirect } from "@tanstack/react-router";
import { getRouteDictionary } from "~/client/shared/i18n/dictionary";
import { useApp } from "~/client/shared/stores/app";
import { normalizeWebLoginSearch } from "~/modules/identity/client/parsers/WebLoginSearch";
import { LoginScreen } from "~/modules/identity/client/screens/LoginScreen";

export const Route = createFileRoute("/login")({
  validateSearch: normalizeWebLoginSearch,
  beforeLoad: async ({ search }) => {
    const { hasWebAccess } = useApp.getState();
    if (await hasWebAccess()) throw redirect({ href: search.redirect });
  },
  component: LoginRoute,
  head: ({ match }) => {
    const { loginPage, meta } = getRouteDictionary(match);
    return { meta: [{ title: `${loginPage.heading} - ${meta.siteTitle}` }] };
  },
});

function LoginRoute() {
  const search = Route.useSearch();
  return <LoginScreen redirectTo={search.redirect} />;
}
