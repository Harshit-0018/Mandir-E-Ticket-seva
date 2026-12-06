import { type ArgumentsHost, Catch, type ExceptionFilter, Logger } from "@nestjs/common";
import { PROBLEM_CONTENT_TYPE } from "@mds/contracts";
import type { Request, Response } from "express";
import { reportError } from "../infra/monitoring/error-reporting.js";
import { toProblemDetails } from "./problem-details.js";

@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  /** `onServerError` feeds the status page's error count (M8). */
  constructor(private readonly onServerError?: () => void) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request & { id?: string }>();
    const res = http.getResponse<Response>();
    const traceId = typeof req.id === "string" ? req.id : undefined;
    const problem = toProblemDetails(exception, req.originalUrl ?? req.url, traceId);

    if (problem.status >= 500) {
      this.logger.error({ err: exception, traceId }, "Unhandled error");
      this.onServerError?.();
      reportError(exception, {
        traceId,
        route: `${req.method} ${(req.route as { path?: string } | undefined)?.path ?? "?"}`,
      });
    }

    res.status(problem.status).type(PROBLEM_CONTENT_TYPE).json(problem);
  }
}
