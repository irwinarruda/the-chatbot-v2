import { createFileRoute } from "@tanstack/react-router";
import { toStatusResponse } from "~/modules/system/contracts/http/status-mapper";
import { getServer } from "~/server/production";
import { jsonResponse } from "~/server/shared/http/utils/http";

export const Route = createFileRoute("/api/v1/status")({
  server: {
    handlers: {
      async GET() {
        const status = await getServer().services.status.getStatus();
        return jsonResponse(toStatusResponse(status), {
          headers: {
            "Cache-Control": "no-store",
            "Content-Type": "application/json",
          },
        });
      },
    },
  },
});
