import { createFileRoute } from "@tanstack/react-router";
import { getDictionary } from "~/client/shared/i18n/dictionary";
import { HomeScreen } from "~/modules/home/client/screens/HomeScreen";

export const Route = createFileRoute("/")({
  component: HomeScreen,
  head: ({ match }) => ({
    meta: [
      {
        title: getDictionary(match.context.locale).meta.welcomeTitle,
      },
    ],
  }),
});
