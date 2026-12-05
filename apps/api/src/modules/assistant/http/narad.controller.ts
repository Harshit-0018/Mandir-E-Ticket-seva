import { Body, Controller, HttpCode, Inject, Post } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { AskNaradBody, NaradReply } from "@mds/contracts";
import { Public } from "../../../common/auth/decorators.js";
import { NaradService } from "../application/narad.service.js";

@ApiTags("assistant")
@Controller("assistant")
export class NaradController {
  constructor(@Inject(NaradService) private readonly narad: NaradService) {}

  @Post("ask")
  @Public()
  @HttpCode(200)
  @ApiOperation({
    summary:
      "Ask Narad ji, the pilgrimage assistant (answers only from verified temple, crowd and festival data)",
  })
  @ApiResponse({ status: 200, standardSchema: NaradReply })
  ask(@Body({ schema: AskNaradBody }) body: AskNaradBody): Promise<NaradReply> {
    return this.narad.ask(body);
  }
}
