import { createFileRoute } from "@tanstack/react-router";
import { StartAppGoogleLoginRequestDTO } from "~/modules/identity/contracts/http/google-auth";
import { getServer } from "~/server/production";
import { redirectResponse } from "~/server/shared/http/utils/http";

export const Route = createFileRoute("/g/$challenge")({
  server: {
    handlers: {
      async GET({ params, request }) {
        const { auth } = getServer().services;
        const { challenge } = StartAppGoogleLoginRequestDTO.parse(params);
        const result = await auth.handleGoogleLogin(challenge);
        if (result.type === "redirect") return redirectResponse(result.url);
        return redirectResponse(
          new URL("/google/already-signed-in", request.url).href,
        );
      },
    },
  },
});
