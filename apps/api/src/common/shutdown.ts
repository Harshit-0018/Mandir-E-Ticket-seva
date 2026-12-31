import {
  Global,
  Injectable,
  Logger,
  Module,
  type BeforeApplicationShutdown,
  type NestInterceptor,
  type ExecutionContext,
  type CallHandler,
} from "@nestjs/common";
import type { RequestHandler } from "express";
import { finalize } from "rxjs";
import { PROBLEM_CONTENT_TYPE } from "@mds/contracts";
import { AppException } from "./app-exception.js";
import { toProblemDetails } from "./problem-details.js";

interface Job {
  stop(): Promise<void>;
}

// Nest waits for this hook before closing the listener and running database/cache shutdown hooks.
@Injectable()
export class Shutdown implements BeforeApplicationShutdown, NestInterceptor {
  private readonly jobs: Job[] = [];
  private readonly streams = new Set<() => void>();
  private pending = 0;
  private idle?: () => void;
  private drain?: Promise<void>;
  register(...jobs: Job[]) {
    this.jobs.push(...jobs);
  }
  private track() {
    this.pending++;
    let finished = false;
    return () => {
      if (finished) return;
      finished = true;
      if (--this.pending === 0) this.idle?.();
    };
  }
  readonly gate: RequestHandler = (req, res, next) => {
    if (this.drain) {
      res.setHeader("Connection", "close");
      res.setHeader("Retry-After", "3");
      res
        .status(503)
        .type(PROBLEM_CONTENT_TYPE)
        .json(
          toProblemDetails(
            new AppException("SERVICE_UNAVAILABLE", 503, "Server restarting"),
            req.originalUrl,
          ),
        );
      return;
    }
    const done = this.track();
    res.once("finish", done);
    res.once("close", done);
    next();
  };
  // A client can disconnect while the transaction is still executing.
  intercept(_context: ExecutionContext, next: CallHandler) {
    const done = this.track();
    return next.handle().pipe(finalize(done));
  }
  stream(close: () => void) {
    if (this.drain) close();
    else this.streams.add(close);
    return () => this.streams.delete(close);
  }
  beforeApplicationShutdown(signal?: string) {
    if (!this.drain) {
      if (signal) {
        // Last resort for a stuck dependency or incomplete request. Nest re-raises the signal on clean exit.
        setTimeout(() => {
          Logger.error("Shutdown deadline exceeded", "Shutdown");
          process.exit(1);
        }, 25000).unref();
      }
      this.drain = Promise.resolve().then(async () => {
        for (const close of this.streams) close();
        const stopped = await Promise.allSettled(this.jobs.map(async (job) => job.stop()));
        if (stopped.some((r) => r.status === "rejected"))
          Logger.error("Background job failed during shutdown", "Shutdown");
        if (this.pending)
          await new Promise<void>((resolve) => {
            this.idle = resolve;
          });
      });
    }
    return this.drain;
  }
}
@Global()
@Module({ providers: [Shutdown], exports: [Shutdown] })
export class ShutdownModule {}
