import { createFileRoute } from "@tanstack/react-router";
import { getRouteDictionary } from "~/client/shared/i18n/dictionary";
import { requireWebAccess } from "~/modules/identity/client/routes/requireWebAccess";
import { normalizeOAuthConsentSearch } from "~/modules/mcp/client/parsers/OAuthConsentSearch";
import { OAuthConsentScreen } from "~/modules/mcp/client/screens/OAuthConsentScreen";

export const Route = createFileRoute("/oauth/authorize")({
  validateSearch: normalizeOAuthConsentSearch,
  beforeLoad: requireWebAccess,
  component: OAuthConsentRoute,
  head: ({ match }) => {
    const { oauthConsentPage, meta } = getRouteDictionary(match);
    return {
      meta: [
        {
          title: `${oauthConsentPage.heading} - ${meta.siteTitle}`,
        },
        { name: "robots", content: "noindex" },
      ],
    };
  },
});

function OAuthConsentRoute() {
  return <OAuthConsentScreen authorizationQuery={Route.useSearch().request} />;
}
