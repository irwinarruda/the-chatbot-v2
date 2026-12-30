import { createFileRoute } from "@tanstack/react-router";
import { getServer } from "~/server/production";
import { jsonResponse, textResponse } from "~/server/shared/http/utils/http";

export const Route = createFileRoute("/api/v1/whatsapp/webhook")({
  server: {
    handlers: {
      async GET({ request }) {
        const { messaging } = getServer().services;
        const url = new URL(request.url);
        const hubMode = url.searchParams.get("hub.mode") ?? "";
        const hubChallenge = url.searchParams.get("hub.challenge") ?? "";
        const hubVerifyToken = url.searchParams.get("hub.verify_token") ?? "";
        messaging.validateWebhook(hubMode, hubVerifyToken);
        return textResponse(hubChallenge);
      },
      async POST({ request }) {
        const { messaging } = getServer().services;
        const xHubSignature256 =
          request.headers.get("x-hub-signature-256") ?? "";
        const stringifiedBody = await request.text();
        await messaging.receiveWhatsAppMessage(
          stringifiedBody,
          xHubSignature256,
        );
        return jsonResponse(undefined);
      },
    },
  },
});
