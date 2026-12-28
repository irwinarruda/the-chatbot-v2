import { createFileRoute } from "@tanstack/react-router";
import { ChatScreen } from "~/modules/chat/client/screens/ChatScreen";
import { requireWebAccess } from "~/modules/identity/client/routes/requireWebAccess";

export const Route = createFileRoute("/chat/")({
  beforeLoad: requireWebAccess,
  component: ChatScreen,
  head: () => ({
    meta: [{ title: "Chat - The Chatbot" }],
  }),
});
