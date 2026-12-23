import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post } from "@nestjs/common";
import { ApiNoContentResponse, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import {
  DirectoryVisibilityBody,
  AcceptInvitationBody,
  AcceptInvitationResponse,
  CreateTempleBody,
  InviteMemberBody,
  MemberList,
  TempleList,
  TempleTenant,
  UpdateMembershipBody,
} from "@mds/contracts";
import { z } from "zod";
import {
  CurrentTempleScope,
  RequirePlatformPermission,
  RequireTemplePermission,
} from "../../../common/auth/access.js";
import { CurrentPrincipal, RequestId } from "../../../common/auth/decorators.js";
import type { Principal } from "../../../common/auth/principal.js";
import type { TempleScope } from "../../../common/auth/temple-scope.js";
import { TenancyService } from "../application/tenancy.service.js";

const Uuid = z.uuid();

@ApiTags("tenancy")
@Controller()
export class TenancyController {
  constructor(@Inject(TenancyService) private readonly tenancy: TenancyService) {}

  // ----- Platform administration -----

  @Post("admin/temples")
  @RequirePlatformPermission("platform.temples.manage")
  @ApiOperation({ summary: "Onboard a temple tenant (optionally inviting its first administrator)" })
  @ApiResponse({ status: 201, standardSchema: TempleTenant })
  createTemple(
    @CurrentPrincipal() p: Principal,
    @Body({ schema: CreateTempleBody }) body: CreateTempleBody,
    @RequestId() requestId?: string,
  ): Promise<TempleTenant> {
    return this.tenancy.createTemple(p, body, requestId);
  }

  @Patch("admin/temples/:id/visibility")
  @RequirePlatformPermission("platform.temples.manage")
  @ApiOperation({ summary: "Set public directory visibility without changing content or booking authority" })
  @ApiResponse({ status: 200, standardSchema: TempleTenant })
  setDirectoryVisibility(
    @CurrentPrincipal() p: Principal,
    @Param("id", { schema: Uuid }) id: string,
    @Body({ schema: DirectoryVisibilityBody }) body: DirectoryVisibilityBody,
    @RequestId() requestId?: string,
  ) {
    return this.tenancy.setDirectoryVisibility(p, id, body.directoryVisible, requestId);
  }
  @Get("admin/temples")
  @RequirePlatformPermission("platform.temples.read")
  @ApiOperation({ summary: "List temple tenants" })
  @ApiResponse({ status: 200, standardSchema: TempleList })
  async listTemples() {
    return { items: await this.tenancy.listTemples() };
  }

  // ----- Temple workspace -----

  @Get("temples/:templeId/members")
  @RequireTemplePermission("members.read")
  @ApiOperation({ summary: "Members and open invitations of a temple" })
  @ApiResponse({ status: 200, standardSchema: MemberList })
  listMembers(@CurrentTempleScope() scope: TempleScope): Promise<MemberList> {
    return this.tenancy.listMembers(scope);
  }

  @Post("temples/:templeId/invitations")
  @HttpCode(204)
  @RequireTemplePermission("members.manage")
  @ApiOperation({ summary: "Invite someone by email (re-inviting replaces the previous invitation)" })
  @ApiNoContentResponse()
  invite(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Body({ schema: InviteMemberBody }) body: InviteMemberBody,
    @RequestId() requestId?: string,
  ): Promise<void> {
    return this.tenancy.invite(scope, p, body, requestId);
  }

  @Delete("temples/:templeId/invitations/:invitationId")
  @HttpCode(204)
  @RequireTemplePermission("members.manage")
  @ApiOperation({ summary: "Revoke an open invitation" })
  @ApiNoContentResponse()
  revoke(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Param("invitationId", { schema: Uuid }) invitationId: string,
    @RequestId() requestId?: string,
  ): Promise<void> {
    return this.tenancy.revokeInvitation(scope, p, invitationId, requestId);
  }

  @Patch("temples/:templeId/members/:membershipId")
  @HttpCode(204)
  @RequireTemplePermission("members.manage")
  @ApiOperation({ summary: "Change a member's role or suspend/reactivate them" })
  @ApiNoContentResponse()
  updateMember(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Param("membershipId", { schema: Uuid }) membershipId: string,
    @Body({ schema: UpdateMembershipBody }) body: UpdateMembershipBody,
    @RequestId() requestId?: string,
  ): Promise<void> {
    return this.tenancy.updateMembership(scope, p, membershipId, body, requestId);
  }

  // ----- Invitee -----

  @Post("invitations/accept")
  @HttpCode(200)
  @ApiOperation({ summary: "Accept an invitation (must be signed in with the invited email)" })
  @ApiResponse({ status: 200, standardSchema: AcceptInvitationResponse })
  accept(
    @CurrentPrincipal() p: Principal,
    @Body({ schema: AcceptInvitationBody }) body: AcceptInvitationBody,
    @RequestId() requestId?: string,
  ) {
    return this.tenancy.acceptInvitation(p, body, requestId);
  }
}
