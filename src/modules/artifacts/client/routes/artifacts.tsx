import { createFileRoute } from "@tanstack/react-router";
import { ArtifactsScreen } from "~/modules/artifacts/client/screens/ArtifactsScreen";
import { requireWebAccess } from "~/modules/identity/client/routes/requireWebAccess";

export const Route = createFileRoute("/artifacts")({
  beforeLoad: requireWebAccess,
  component: ArtifactsScreen,
  head: () => ({ meta: [{ title: "Artifacts - The Chatbot" }] }),
});
