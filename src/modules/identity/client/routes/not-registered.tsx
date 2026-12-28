import { createFileRoute, redirect } from "@tanstack/react-router";
import { getRouteDictionary } from "~/client/shared/i18n/dictionary";
import { useApp } from "~/client/shared/stores/app";
import { normalizeWebLoginSearch } from "~/modules/identity/client/parsers/WebLoginSearch";
import { NotRegisteredScreen } from "~/modules/identity/client/screens/NotRegisteredScreen";

export const Route = createFileRoute("/not-registered")({
  validateSearch: normalizeWebLoginSearch,
  beforeLoad: async ({ search }) => {
    const { hasWebAccess } = useApp.getState();
    if (await hasWebAccess()) throw redirect({ href: search.redirect });
  },
  component: NotRegisteredRoute,
  head: ({ match }) => {
    const { notRegisteredPage, meta } = getRouteDictionary(match);
    return {
      meta: [{ title: `${notRegisteredPage.heading} - ${meta.siteTitle}` }],
    };
  },
});

function NotRegisteredRoute() {
  const search = Route.useSearch();
  return <NotRegisteredScreen redirectTo={search.redirect} />;
}
