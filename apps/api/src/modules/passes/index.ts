import { Module } from "@nestjs/common";
import { PassTokenService } from "./application/pass-token.service.js";

export { type PassClaims, PassTokenService } from "./application/pass-token.service.js";

/** Pass signing and verification, shared by booking (issuing passes) and ticketing (scanning them). */
@Module({ providers: [PassTokenService], exports: [PassTokenService] })
export class PassesModule {}
