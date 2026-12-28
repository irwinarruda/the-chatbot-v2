import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { toMessageLocale } from "~/modules/chat/domain/message-locale";
import { getServer } from "~/server/production";
import { requireWebUser } from "~/server/shared/http/utils/web-user";
import { assertValid } from "~/shared/domain/domain-errors";
import { streamWebChatResponse } from "./stream-web-chat-response.controller";

export const Route = createFileRoute("/api/v1/web/audio")({
  server: {
    handlers: {
      async POST({ request, context }) {
        const { email } = requireWebUser(context);
        const contentType = request.headers.get("content-type") ?? "";
        assertValid(
          contentType.startsWith("audio/"),
          "Content-Type must be an audio type",
          "Provide a supported audio content type.",
        );
        const buffer = Buffer.from(await request.arrayBuffer());
        const clientMessageId = z
          .string()
          .uuid()
          .parse(request.headers.get("x-client-message-id"));
        const { logger, services } = getServer();
        return streamWebChatResponse(
          services.messaging,
          services.aiModels,
          email,
          {
            audioBuffer: buffer,
            mimeType: contentType,
            clientMessageId,
          },
          toMessageLocale(context.prefs.locale),
          logger,
        );
      },
    },
  },
});
