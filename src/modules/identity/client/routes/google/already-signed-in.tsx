import { createFileRoute } from "@tanstack/react-router";
import { getRouteDictionary } from "~/client/shared/i18n/dictionary";
import { SignedInScreen } from "~/modules/identity/client/screens/SignedInScreen";

export const Route = createFileRoute("/google/already-signed-in")({
  component: AlreadySignedInRoute,
  head: ({ match }) => ({
    meta: [{ title: getRouteDictionary(match).meta.connectedTitle }],
  }),
});

function AlreadySignedInRoute() {
  return <SignedInScreen page="alreadySignedInPage" />;
}
