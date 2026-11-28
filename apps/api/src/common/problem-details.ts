import { HttpException, HttpStatus } from "@nestjs/common";
import type { ErrorCode, ProblemDetails } from "@mds/contracts";
import { AppException } from "./app-exception.js";

const ERROR_DOCS_BASE = "https://docs.mandirdarshanseva.example/errors/";

const STATUS_TO_CODE: Record<number, ErrorCode> = {
  400: "VALIDATION_FAILED",
  401: "UNAUTHENTICATED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  422: "VALIDATION_FAILED",
  429: "RATE_LIMITED",
  503: "SERVICE_UNAVAILABLE",
};

const STATUS_TITLES: Record<number, string> = {
  400: "Request validation failed",
  401: "Authentication required",
  403: "Not allowed",
  404: "Resource not found",
  409: "Conflict",
  422: "Request validation failed",
  429: "Too many requests",
  503: "Service unavailable",
};

const slug = (code: ErrorCode) => code.toLowerCase().replace(/_/g, "-");

/** Pure mapping from any thrown value to an RFC 9457 problem document. */
export function toProblemDetails(error: unknown, instance: string, traceId?: string): ProblemDetails {
  if (error instanceof AppException) {
    return {
      type: ERROR_DOCS_BASE + slug(error.code),
      title: error.title,
      status: error.status,
      code: error.code,
      ...(error.detail ? { detail: error.detail } : {}),
      ...(error.fieldErrors ? { errors: error.fieldErrors } : {}),
      instance,
      ...(traceId ? { traceId } : {}),
    };
  }

  if (error instanceof HttpException) {
    const status = error.getStatus();
    const code = STATUS_TO_CODE[status] ?? (status >= 500 ? "INTERNAL_ERROR" : "VALIDATION_FAILED");
    const response = error.getResponse();
    const messages =
      typeof response === "object" && response !== null && "message" in response
        ? (response as { message: unknown }).message
        : undefined;
    const errors = Array.isArray(messages)
      ? messages.map((m) => {
          const text = String(m);
          const idx = text.indexOf(": ");
          return idx > 0
            ? { path: text.slice(0, idx), message: text.slice(idx + 2) }
            : { path: "", message: text };
        })
      : undefined;
    return {
      type: ERROR_DOCS_BASE + slug(code),
      title: STATUS_TITLES[status] ?? "Request failed",
      status,
      code,
      ...(typeof messages === "string" ? { detail: messages } : {}),
      ...(errors ? { errors } : {}),
      instance,
      ...(traceId ? { traceId } : {}),
    };
  }

  // Unknown errors: never leak internals to clients.
  return {
    type: ERROR_DOCS_BASE + slug("INTERNAL_ERROR"),
    title: "Internal server error",
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    code: "INTERNAL_ERROR",
    instance,
    ...(traceId ? { traceId } : {}),
  };
}
