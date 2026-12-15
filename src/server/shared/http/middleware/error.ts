import { createMiddleware } from "@tanstack/react-start";
import { getServer } from "~/server/production";
import { loggingMiddleware } from "~/server/shared/http/middleware/logging";
import { createApiErrorResponse } from "~/server/shared/http/utils/api-error-response";

export const errorMiddleware = createMiddleware({
  type: "request",
})
  .middleware([loggingMiddleware])
  .server(async ({ next, pathname, context }) => {
    const isApi = pathname.startsWith("/api/");
    if (isApi) {
      getServer();
    }

    try {
      return await next();
    } catch (error) {
      if (!isApi) {
        throw error;
      }
      context.requestLog.failure = error;
      return createApiErrorResponse(error);
    }
  });
