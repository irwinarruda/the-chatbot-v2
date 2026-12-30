import { createFileRoute } from "@tanstack/react-router";
import { getServer } from "~/server/production";
import { redirectResponse } from "~/server/shared/http/utils/http";

export const Route = createFileRoute("/api/v1/google/redirect")({
  server: {
    handlers: {
      async GET({ request }) {
        const accounts = getServer().services.accounts;
        const { searchParams } = new URL(request.url);
        await accounts.completeGoogleSignIn(
          searchParams.get("state") ?? "",
          searchParams.get("code") ?? "",
        );
        return redirectResponse(new URL("/google/thank-you", request.url).href);
      },
    },
  },
});
