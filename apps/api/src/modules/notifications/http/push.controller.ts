import { Body, Controller, HttpCode, Inject, Post } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { RegisterPushDevice, UnregisterPushDevice } from "@mds/contracts";
import { CurrentPrincipal } from "../../../common/auth/decorators.js";
import type { Principal } from "../../../common/auth/principal.js";
import { PushService } from "../application/push.service.js";

@ApiTags("me")
@Controller("me/push-devices")
export class PushController {
  constructor(@Inject(PushService) private readonly push: PushService) {}

  @Post()
  @HttpCode(204)
  @ApiOperation({ summary: "Receive booking notifications on this phone (Expo push token)" })
  async register(
    @CurrentPrincipal() me: Principal,
    @Body({ schema: RegisterPushDevice }) body: RegisterPushDevice,
  ): Promise<void> {
    await this.push.register(me.userId, body);
  }

  @Post("unregister")
  @HttpCode(204)
  @ApiOperation({ summary: "Stop booking notifications on this phone" })
  async unregister(
    @CurrentPrincipal() me: Principal,
    @Body({ schema: UnregisterPushDevice }) body: UnregisterPushDevice,
  ): Promise<void> {
    await this.push.unregister(me.userId, body.token);
  }
}
