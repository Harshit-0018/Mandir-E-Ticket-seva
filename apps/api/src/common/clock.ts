import { Global, Injectable, Module } from "@nestjs/common";

/** Current time, injectable so time-dependent use cases can be tested deterministically. */
@Injectable()
export class Clock {
  now(): Date {
    return new Date();
  }
}

@Global()
@Module({ providers: [Clock], exports: [Clock] })
export class ClockModule {}
