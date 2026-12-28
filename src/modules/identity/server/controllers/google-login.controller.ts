import { createFileRoute } from "@tanstack/react-router";
import { StartAppGoogleLoginRequestDTO } from "~/modules/identity/contracts/http/google-auth";
import { getServer } from "~/server/production";
import { Http } from "~/server/shared/http/utils/http";

export const Route = createFileRoute("/g/$challenge")({
  server: {
    handlers: {
      async GET({ params, request }) {
        const { auth } = getServer().services;
        const { challenge } = StartAppGoogleLoginRequestDTO.parse(params);
        const result = await auth.handleGoogleLogin(challenge);
        if (result.type === "redirect") return Http.redirect(result.url);
        return Http.redirect(
          new URL("/google/already-signed-in", request.url).href,
        );
      },
    },
  },
});
