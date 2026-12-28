import { createMiddleware } from "@tanstack/react-start";
import { routes } from "~/routes";
import { getServer } from "~/server/production";
import { AppError } from "~/server/shared/errors/application-errors";
import { logRequest } from "~/server/shared/http/utils/request-log";
import { createRouteTemplateMatcher } from "~/server/shared/http/utils/route-template";

const matchRouteTemplate = createRouteTemplateMatcher(routes);

export interface RequestLog {
  failure?: unknown;
}

export interface RequestLogContext {
  requestLog: RequestLog;
}

export const loggingMiddleware = createMiddleware({
  type: "request",
}).server<RequestLogContext>(async ({ next, request, pathname }) => {
  const { logger } = getServer();
  const startedAt = performance.now();
  const requestLog: RequestLog = {};
  const route = matchRouteTemplate(pathname);
  return logger.scope({ "request.id": crypto.randomUUID() }, async () => {
    try {
      const result = await next({ context: { requestLog } });
      logRequest(logger, {
        method: request.method,
        route,
        statusCode: result.response.status,
        durationMs: performance.now() - startedAt,
        failure: requestLog.failure,
      });
      return result;
    } catch (error) {
      logRequest(logger, {
        method: request.method,
        route,
        statusCode: error instanceof AppError ? error.statusCode : 500,
        durationMs: performance.now() - startedAt,
        failure: error,
      });
      throw error;
    }
  });
});
