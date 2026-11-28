import type { MetadataRoute } from "next";
import { getSitemap } from "@/lib/catalog";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const temples = await getSitemap().catch(() => []);
  return [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/temples`, changeFrequency: "daily", priority: 0.8 },
    ...temples.map((t) => ({
      url: `${SITE_URL}/temples/${t.slug}`,
      lastModified: new Date(t.publishedAt),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
  ];
}
