import { Controller, Get, Header, Inject, Param, Query } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import {
  CatalogFacets,
  PublicTempleProfile,
  SitemapEntries,
  SupportedLocale,
  TempleSearchQuery,
  TempleSearchResult,
  TempleSummary,
} from "@mds/contracts";
import { z } from "zod";
import { Public } from "../../../common/auth/decorators.js";
import { CatalogQueryService } from "../application/catalog-query.service.js";

const Slug = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  .max(80);
const LocaleQuery = z.object({ locale: SupportedLocale.default("en") });
const CACHE = "public, max-age=60, s-maxage=300, stale-while-revalidate=600";

/** Public, unauthenticated catalogue. Only ACTIVE temples with published content are visible. */
@ApiTags("catalog")
@Public()
@Controller("catalog")
export class CatalogController {
  constructor(@Inject(CatalogQueryService) private readonly catalog: CatalogQueryService) {}

  @Get("temples")
  @Header("Cache-Control", CACHE)
  @ApiOperation({ summary: "Search temples by text (typo-tolerant), state, deity, booking mode or distance" })
  @ApiResponse({ status: 200, standardSchema: TempleSearchResult })
  search(@Query({ schema: TempleSearchQuery }) q: TempleSearchQuery): Promise<TempleSearchResult> {
    return this.catalog.search(q);
  }

  @Get("temples/:slug")
  @Header("Cache-Control", CACHE)
  @ApiOperation({ summary: "Published temple profile with sources for every section" })
  @ApiResponse({ status: 200, standardSchema: PublicTempleProfile })
  profile(
    @Param("slug", { schema: Slug }) slug: string,
    @Query({ schema: LocaleQuery }) q: { locale: SupportedLocale },
  ): Promise<PublicTempleProfile> {
    return this.catalog.profile(slug, q.locale);
  }

  @Get("temples/:slug/nearby")
  @Header("Cache-Control", CACHE)
  @ApiOperation({ summary: "Published temples within 50 km, nearest first" })
  @ApiResponse({ status: 200, standardSchema: z.object({ items: z.array(TempleSummary) }) })
  async nearby(
    @Param("slug", { schema: Slug }) slug: string,
    @Query({ schema: LocaleQuery }) q: { locale: SupportedLocale },
  ) {
    return { items: await this.catalog.nearby(slug, q.locale) };
  }

  @Get("facets")
  @Header("Cache-Control", CACHE)
  @ApiOperation({ summary: "States and deities with published temples, for filters" })
  @ApiResponse({ status: 200, standardSchema: CatalogFacets })
  facets(): Promise<CatalogFacets> {
    return this.catalog.facets();
  }

  @Get("sitemap")
  @Header("Cache-Control", CACHE)
  @ApiOperation({
    summary: "Slugs and publication dates of published non-demo temples, for the website sitemap",
  })
  @ApiResponse({ status: 200, standardSchema: SitemapEntries })
  sitemap() {
    return this.catalog.sitemap();
  }
}
