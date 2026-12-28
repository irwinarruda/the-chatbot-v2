import { createFileRoute } from "@tanstack/react-router";
import { getRouteDictionary } from "~/client/shared/i18n/dictionary";
import { SignedInScreen } from "~/modules/identity/client/screens/SignedInScreen";

export const Route = createFileRoute("/google/thank-you")({
  component: ThankYouRoute,
  head: ({ match }) => ({
    meta: [{ title: getRouteDictionary(match).meta.thankYouTitle }],
  }),
});

function ThankYouRoute() {
  return <SignedInScreen page="thankYouPage" />;
}
