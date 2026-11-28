import type { ErrorCode } from "@mds/contracts";

/**
 * Domain/application error carrying a stable error code (LLD §8).
 * Thrown from use cases; mapped to RFC 9457 problem details by ProblemDetailsFilter.
 */
export class AppException extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly status: number,
    readonly title: string,
    readonly detail?: string,
    readonly fieldErrors?: { path: string; message: string }[],
  ) {
    super(detail ?? title);
    this.name = "AppException";
  }
}
