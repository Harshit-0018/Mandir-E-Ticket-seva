import { type ArgumentsHost, Catch, type ExceptionFilter, Logger } from "@nestjs/common";
import { PROBLEM_CONTENT_TYPE } from "@mds/contracts";
import type { Request, Response } from "express";
import { toProblemDetails } from "./problem-details.js";

@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request & { id?: string }>();
    const res = http.getResponse<Response>();
    const traceId = typeof req.id === "string" ? req.id : undefined;
    const problem = toProblemDetails(exception, req.originalUrl ?? req.url, traceId);

    if (problem.status >= 500) {
      this.logger.error({ err: exception, traceId }, "Unhandled error");
    }

    res.status(problem.status).type(PROBLEM_CONTENT_TYPE).json(problem);
  }
}
