import { AppError } from "~/server/shared/errors/application-errors";
import { toExceptionAttributes } from "~/server/shared/errors/exception-attributes";
import {
  type LogAttributes,
  type LoggerGateway,
  LogSeverity,
} from "~/server/shared/gateways/logger";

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
      "exception.cause": toExceptionAttributes(failure)["exception.cause"],
    };
  }
  const exception = toExceptionAttributes(
    failure instanceof AppError && failure.cause ? failure.cause : failure,
  );
  return { "error.type": exception["exception.type"], ...exception };
}
