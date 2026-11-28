import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { ContentState, ReviewDecisionBody, ReviewQueue, SaveDraftBody } from "@mds/contracts";
import { z } from "zod";
import {
  CurrentTempleScope,
  RequirePlatformPermission,
  RequireTemplePermission,
} from "../../../common/auth/access.js";
import { CurrentPrincipal, RequestId } from "../../../common/auth/decorators.js";
import type { Principal } from "../../../common/auth/principal.js";
import type { TempleScope } from "../../../common/auth/temple-scope.js";
import { ContentService } from "../application/content.service.js";

const Uuid = z.uuid();

/** Temple staff edit their temple's content; platform reviewers approve it before it goes public. */
@ApiTags("content")
@Controller()
export class ContentController {
  constructor(@Inject(ContentService) private readonly content: ContentService) {}

  // ----- Temple workspace -----

  @Get("temples/:templeId/content")
  @RequireTemplePermission("content.edit")
  @ApiOperation({ summary: "Working draft and published content of a temple" })
  @ApiResponse({ status: 200, standardSchema: ContentState })
  get(@CurrentTempleScope() scope: TempleScope): Promise<ContentState> {
    return this.content.getState(scope.templeId);
  }

  @Put("temples/:templeId/content/draft")
  @RequireTemplePermission("content.edit")
  @ApiOperation({ summary: "Save the working draft (may be incomplete)" })
  @ApiResponse({ status: 200, standardSchema: ContentState })
  save(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @Body({ schema: SaveDraftBody }) body: SaveDraftBody,
    @RequestId() requestId?: string,
  ): Promise<ContentState> {
    return this.content.saveDraft(scope.templeId, p, body.document, requestId);
  }

  @Post("temples/:templeId/content/submit")
  @HttpCode(200)
  @RequireTemplePermission("content.edit")
  @ApiOperation({ summary: "Submit the draft for review (fully validated)" })
  @ApiResponse({ status: 200, standardSchema: ContentState })
  submit(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @RequestId() requestId?: string,
  ) {
    return this.content.submit(scope.templeId, p, requestId);
  }

  @Post("temples/:templeId/content/withdraw")
  @HttpCode(200)
  @RequireTemplePermission("content.edit")
  @ApiOperation({ summary: "Withdraw a submission to edit it again" })
  @ApiResponse({ status: 200, standardSchema: ContentState })
  withdraw(
    @CurrentTempleScope() scope: TempleScope,
    @CurrentPrincipal() p: Principal,
    @RequestId() requestId?: string,
  ) {
    return this.content.withdraw(scope.templeId, p, requestId);
  }

  // ----- Platform: editing on behalf of temples without staff (INFO_ONLY / EXTERNAL_OFFICIAL) -----

  @Get("admin/temples/:id/content")
  @RequirePlatformPermission("platform.content.edit")
  @ApiOperation({ summary: "Content of any temple (platform)" })
  @ApiResponse({ status: 200, standardSchema: ContentState })
  adminGet(@Param("id", { schema: Uuid }) id: string): Promise<ContentState> {
    return this.content.getState(id);
  }

  @Put("admin/temples/:id/content/draft")
  @RequirePlatformPermission("platform.content.edit")
  @ApiOperation({ summary: "Save a draft for any temple (platform)" })
  @ApiResponse({ status: 200, standardSchema: ContentState })
  adminSave(
    @Param("id", { schema: Uuid }) id: string,
    @CurrentPrincipal() p: Principal,
    @Body({ schema: SaveDraftBody }) body: SaveDraftBody,
    @RequestId() requestId?: string,
  ): Promise<ContentState> {
    return this.content.saveDraft(id, p, body.document, requestId);
  }

  @Post("admin/temples/:id/content/submit")
  @HttpCode(200)
  @RequirePlatformPermission("platform.content.edit")
  @ApiOperation({ summary: "Submit a draft for review (platform)" })
  @ApiResponse({ status: 200, standardSchema: ContentState })
  adminSubmit(
    @Param("id", { schema: Uuid }) id: string,
    @CurrentPrincipal() p: Principal,
    @RequestId() requestId?: string,
  ) {
    return this.content.submit(id, p, requestId);
  }

  @Post("admin/temples/:id/content/withdraw")
  @HttpCode(200)
  @RequirePlatformPermission("platform.content.edit")
  @ApiOperation({ summary: "Withdraw a submission (platform)" })
  @ApiResponse({ status: 200, standardSchema: ContentState })
  adminWithdraw(
    @Param("id", { schema: Uuid }) id: string,
    @CurrentPrincipal() p: Principal,
    @RequestId() requestId?: string,
  ) {
    return this.content.withdraw(id, p, requestId);
  }

  // ----- Platform: review queue -----

  @Get("admin/content/reviews")
  @RequirePlatformPermission("platform.content.review")
  @ApiOperation({ summary: "Revisions waiting for review, oldest first" })
  @ApiResponse({ status: 200, standardSchema: ReviewQueue })
  queue(): Promise<ReviewQueue> {
    return this.content.reviewQueue();
  }

  @Get("admin/content/reviews/:revisionId")
  @RequirePlatformPermission("platform.content.review")
  @ApiOperation({ summary: "A revision under review with the currently published content, for comparison" })
  @ApiResponse({ status: 200, standardSchema: ContentState })
  forReview(@Param("revisionId", { schema: Uuid }) revisionId: string): Promise<ContentState> {
    return this.content.getForReview(revisionId);
  }

  @Post("admin/content/reviews/:revisionId")
  @HttpCode(200)
  @RequirePlatformPermission("platform.content.review")
  @ApiOperation({ summary: "Approve (publishes immediately) or reject with a reason" })
  @ApiResponse({ status: 200, standardSchema: ContentState })
  decide(
    @Param("revisionId", { schema: Uuid }) revisionId: string,
    @CurrentPrincipal() p: Principal,
    @Body({ schema: ReviewDecisionBody }) body: ReviewDecisionBody,
    @RequestId() requestId?: string,
  ): Promise<ContentState> {
    return this.content.review(revisionId, p, body, requestId);
  }
}
