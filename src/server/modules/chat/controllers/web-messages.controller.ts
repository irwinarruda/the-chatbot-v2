import { createFileRoute } from "@tanstack/react-router";
import {
  ChatOlderCursorDTO,
  SendWebMessageRequestDTO,
} from "~/contracts/http/chat/chat";
import { toChatMessagesResponse } from "~/contracts/http/chat/chat-mapper";
import { toMessageLocale } from "~/domain/chat/message-locale";
import { getServer } from "~/server/production";
import { Http } from "~/server/shared/http/utils/http";
import { parseJsonRequest } from "~/server/shared/http/utils/json-request";
import { streamWebChatResponse } from "./stream-web-chat-response.controller";

export const Route = createFileRoute("/api/v1/web/messages")({
  server: {
    handlers: {
      async GET({ request, context }) {
        const messagingService = getServer().services.messaging;
        const rawBefore = new URL(request.url).searchParams.get("before");
        const before = rawBefore
          ? ChatOlderCursorDTO.parse(rawBefore)
          : undefined;
        const page = await messagingService.getWebChatPage(
          context.webAuth.email,
          before,
        );
        return Http.json(
          toChatMessagesResponse(
            page,
            await messagingService.getModelConfiguration(
              context.webAuth.userId,
            ),
          ),
        );
      },
      async POST({ request, context }) {
        const messagingService = getServer().services.messaging;
        const body = SendWebMessageRequestDTO.parse(
          await parseJsonRequest(request),
        );
        return streamWebChatResponse(
          messagingService,
          context.webAuth.email,
          body,
          toMessageLocale(context.prefs.locale),
          getServer().logger,
        );
      },
    },
  },
});
