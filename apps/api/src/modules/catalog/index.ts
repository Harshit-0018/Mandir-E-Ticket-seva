import { Module } from "@nestjs/common";
import { CatalogQueryService } from "./application/catalog-query.service.js";
import { ContentService } from "./application/content.service.js";
import { RevalidationHandler } from "./application/revalidation.handler.js";
import { TempleGatesService } from "./application/temple-gates.service.js";
import { CatalogController } from "./http/catalog.controller.js";
import { ContentController } from "./http/content.controller.js";

export { ContentService, TEMPLE_PUBLISHED } from "./application/content.service.js";
export { CatalogQueryService } from "./application/catalog-query.service.js";
export { TempleGatesService } from "./application/temple-gates.service.js";

@Module({
  controllers: [CatalogController, ContentController],
  providers: [ContentService, CatalogQueryService, RevalidationHandler, TempleGatesService],
  exports: [ContentService, CatalogQueryService, TempleGatesService],
})
export class CatalogModule {}
