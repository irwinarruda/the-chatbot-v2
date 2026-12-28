import { ZodError } from "zod";
import {
  AppError,
  InternalServerException,
} from "~/server/shared/errors/application-errors";
import { ApiErrorResponseDTO } from "~/shared/contracts/http/api-error";
import { ValidationException } from "~/shared/domain/domain-errors";

export function createApiErrorResponse(error: unknown): Response {
  const response = ApiErrorResponseDTO.parse(describeFailure(error));
  return new Response(JSON.stringify(response), {
    status: response.statusCode,
    headers: { "Content-Type": "application/json" },
  });
}

function describeFailure(error: unknown): ApiErrorResponseDTO {
  if (error instanceof ValidationException) {
    return {
      message: error.message,
      action: error.action,
      name: error.name,
      statusCode: 400,
    };
  }
  if (error instanceof ZodError) {
    return {
      message: "The request contains invalid data.",
      action: "Correct the invalid fields and try again.",
      name: "ValidationException",
      statusCode: 400,
      details: {
        issues: error.issues.map((issue) => ({
          code: issue.code,
          message: issue.message,
          path: issue.path.map(String),
        })),
      },
    };
  }
  if (error instanceof AppError) {
    return error.toResponse();
  }
  const internalError = error instanceof Error ? error : undefined;
  return new InternalServerException(internalError).toResponse();
}
