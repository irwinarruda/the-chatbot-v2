import { createFileRoute } from "@tanstack/react-router";
import { requireWebAccess } from "~/modules/identity/client/routes/requireWebAccess";
import { ConnectedAppsScreen } from "~/modules/mcp/client/screens/ConnectedAppsScreen";

export const Route = createFileRoute("/connected-apps")({
  beforeLoad: requireWebAccess,
  component: ConnectedAppsScreen,
  head: () => ({ meta: [{ title: "Connected apps - The Chatbot" }] }),
});
