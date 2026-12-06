import { Body, Controller, Headers, HttpCode, Inject, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { IngestCrowdBody, IngestResult } from "@mds/contracts";
import { Public } from "../../../common/auth/decorators.js";
import { CounterService } from "../application/counter.service.js";

/**
 * Crowd readings from authorised counter devices (R3, ADR-042). No session: the device's own key
 * (`Authorization: Bearer mdsck_…`) identifies the temple and, when pinned, the gate.
 */
@ApiTags("crowd")
@Public()
@Controller("ingest")
export class IngestController {
  constructor(@Inject(CounterService) private readonly counters: CounterService) {}

  @Post("crowd")
  @HttpCode(202)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Send 1–50 crowd readings (queue length, waiting minutes or density 1–4) from a counter device",
  })
  @ApiResponse({ status: 202, standardSchema: IngestResult })
  ingest(
    @Headers("authorization") auth: string | undefined,
    @Body({ schema: IngestCrowdBody }) body: IngestCrowdBody,
  ): Promise<IngestResult> {
    const key = auth?.match(/^Bearer\s+(\S+)$/i)?.[1];
    return this.counters.ingest(key, body);
  }
}
