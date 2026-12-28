import { createFileRoute } from "@tanstack/react-router";
import { SendWebMessageRequestDTO } from "~/modules/chat/contracts/http/chat";
import { chatEndpoints } from "~/modules/chat/contracts/http/chat-endpoints";
import { toChatMessagesResponse } from "~/modules/chat/contracts/http/chat-mapper";
import { toMessageLocale } from "~/modules/chat/domain/message-locale";
import { getServer } from "~/server/production";
import { handle } from "~/server/shared/http/utils/handle";
import { parseJsonRequest } from "~/server/shared/http/utils/json-request";
import { requireWebUser } from "~/server/shared/http/utils/web-user";
import { streamWebChatResponse } from "./stream-web-chat-response.controller";

export const Route = createFileRoute("/api/v1/web/messages")({
  server: {
    handlers: {
      GET: handle(chatEndpoints.getMessages, async ({ query, context }) => {
        const { id, email } = requireWebUser(context);
        const { messaging, aiModels } = getServer().services;
        const page = await messaging.getWebChatPage(email, query.before);
        return toChatMessagesResponse(
          page,
          await aiModels.getModelConfiguration(id),
        );
      }),
      async POST({ request, context }) {
        const { email } = requireWebUser(context);
        const { logger, services } = getServer();
        const body = SendWebMessageRequestDTO.parse(
          await parseJsonRequest(request),
        );
        return streamWebChatResponse(
          services.messaging,
          services.aiModels,
          email,
          body,
          toMessageLocale(context.prefs.locale),
          logger,
        );
      },
    },
  },
});
