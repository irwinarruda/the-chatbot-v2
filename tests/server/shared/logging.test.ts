import {
  InternalServerException,
  TooManyRequestsException,
  UnauthorizedException,
} from "~/server/shared/errors/application-errors";
import { LogSeverity } from "~/server/shared/gateways/logger";
import { MemoryLoggerGateway } from "~/server/shared/gateways/memory.logger";
import { logRequest } from "~/server/shared/http/utils/request-log";
import { ValidationException } from "~/shared/domain/domain-errors";

function log(statusCode: number, failure?: unknown) {
  const logger = new MemoryLoggerGateway();
  logRequest(logger, {
    method: "POST",
    route: "/api/v1/web/todos/$todoId",
    statusCode,
    durationMs: 12.6,
    failure,
  });
  return logger.events[0];
}

describe("logRequest", () => {
  test("records one event with the method, route template, status and duration", () => {
    expect(log(200)).toEqual({
      name: "http.request",
      severity: LogSeverity.Info,
      message: "POST /api/v1/web/todos/$todoId 200",
      attributes: {
        "http.request.method": "POST",
        "http.route": "/api/v1/web/todos/$todoId",
        "http.response.status_code": 200,
        duration_ms: 13,
      },
    });
  });

  test("names a rejected request by its error type and leaves the message out", () => {
    const event = log(400, new ValidationException("Todo 'buy milk' is done"));

    expect(event.severity).toBe(LogSeverity.Warn);
    expect(event.attributes).toMatchObject({
      "error.type": "ValidationException",
    });
    expect(JSON.stringify(event)).not.toContain("buy milk");
    expect(log(401, new UnauthorizedException()).attributes).toMatchObject({
      "error.type": "UnauthorizedException",
    });
  });

  test("keeps why another service refused a request", () => {
    const cause = new Error("Quota exceeded for read requests");
    const event = log(
      429,
      new TooManyRequestsException("Google is busy", undefined, cause),
    );

    expect(event.severity).toBe(LogSeverity.Warn);
    expect(event.attributes).toMatchObject({
      "error.type": "TooManyRequestsException",
      "exception.cause": "Quota exceeded for read requests",
    });
  });

  test("describes a server failure by the error that caused it", () => {
    const cause = new TypeError("Cannot read properties of undefined");
    const event = log(500, new InternalServerException(cause));

    expect(event.severity).toBe(LogSeverity.Error);
    expect(event.attributes).toMatchObject({
      "error.type": "TypeError",
      "exception.type": "TypeError",
      "exception.message": "Cannot read properties of undefined",
      "exception.stacktrace": cause.stack,
    });
  });

  test("names a request that matched no route as unmatched", () => {
    const logger = new MemoryLoggerGateway();
    logRequest(logger, {
      method: "GET",
      route: undefined,
      statusCode: 404,
      durationMs: 1,
    });

    expect(logger.events[0].message).toBe("GET unmatched 404");
  });
});
