import { createMiddleware } from "@tanstack/react-start";
import { routes } from "~/routes";
import { getServer } from "~/server/production";
import { AppError } from "~/server/shared/errors/application-errors";
import { toExceptionAttributes } from "~/server/shared/errors/exception-attributes";
import {
  type LogAttributes,
  type LoggerGateway,
  LogSeverity,
} from "~/server/shared/gateways/logger";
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
        statusCode: toThrownStatusCode(error),
        durationMs: performance.now() - startedAt,
        failure: error instanceof Response ? undefined : error,
      });
      throw error;
    }
  });
});

export function toThrownStatusCode(thrown: unknown): number {
  if (thrown instanceof Response) return thrown.status;
  if (thrown instanceof AppError) return thrown.statusCode;
  return 500;
}

export interface RequestOutcome {
  method: string;
  route: string | undefined;
  statusCode: number;
  durationMs: number;
  failure?: unknown;
}

export function logRequest(
  logger: LoggerGateway,
  outcome: RequestOutcome,
): void {
  const { method, route, statusCode, failure } = outcome;
  logger.emit({
    name: "http.request",
    severity: toSeverity(statusCode),
    message: `${method} ${route ?? "unmatched"} ${statusCode}`,
    attributes: {
      "http.request.method": method,
      "http.route": route,
      "http.response.status_code": statusCode,
      duration_ms: Math.round(outcome.durationMs),
      ...toFailureAttributes(failure, statusCode),
    },
  });
}

function toSeverity(statusCode: number): LogSeverity {
  if (statusCode >= 500) return LogSeverity.Error;
  if (statusCode >= 400) return LogSeverity.Warn;
  return LogSeverity.Info;
}

function toFailureAttributes(
  failure: unknown,
  statusCode: number,
): LogAttributes {
  if (failure === undefined) return {};
  if (statusCode < 500) {
    return {
      "error.type": failure instanceof Error ? failure.name : "unknown",
    };
  }
  const exception = toExceptionAttributes(
    failure instanceof AppError && failure.cause ? failure.cause : failure,
  );
  return { "error.type": exception["exception.type"], ...exception };
}
