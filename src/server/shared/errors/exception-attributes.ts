import { DomainError } from "~/domain/shared/domain-errors";
import { AppError } from "~/server/shared/errors/application-errors";

const messageLimit = 500;

export function isExpectedFailure(
  error: unknown,
): error is DomainError | AppError {
  return (
    error instanceof DomainError ||
    (error instanceof AppError && error.statusCode < 500)
  );
}

export function toExceptionAttributes(error: unknown) {
  if (!(error instanceof Error)) {
    return { "exception.type": typeof error };
  }
  return {
    "exception.type": error.name,
    "exception.message": error.message.slice(0, messageLimit),
    "exception.stacktrace": isExpectedFailure(error) ? undefined : error.stack,
    "exception.cause":
      error.cause instanceof Error
        ? error.cause.message.slice(0, messageLimit)
        : undefined,
  };
}
