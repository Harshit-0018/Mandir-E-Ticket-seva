import type { MetadataRoute } from "next";
import { getSitemap } from "@/lib/catalog";
import { languageAlternates, localePath } from "@/lib/locale";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
export const dynamic = "force-dynamic";

/** Each page in English with its Hindi, Tamil and Telugu alternates (hreflang), as Google recommends for translated pages. */
function entry(
  path: string,
  extra: Omit<MetadataRoute.Sitemap[number], "url" | "alternates">,
): MetadataRoute.Sitemap[number] {
  const languages = Object.fromEntries(
    Object.entries(languageAlternates(path)).map(([l, p]) => [l, `${SITE_URL}${p}`]),
  );
  return { url: `${SITE_URL}${localePath("en", path)}`, alternates: { languages }, ...extra };
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const temples = await getSitemap().catch(() => []);
  return [
    entry("/", { changeFrequency: "weekly", priority: 1 }),
    entry("/temples", { changeFrequency: "daily", priority: 0.8 }),
    entry("/festivals", { changeFrequency: "monthly", priority: 0.7 }),
    entry("/trip-planner", { changeFrequency: "monthly", priority: 0.7 }),
    entry("/narad", { changeFrequency: "monthly", priority: 0.6 }),
    entry("/for-temples", { changeFrequency: "monthly", priority: 0.5 }),
    entry("/about", { changeFrequency: "monthly", priority: 0.4 }),
    entry("/privacy", { changeFrequency: "yearly", priority: 0.2 }),
    entry("/terms", { changeFrequency: "yearly", priority: 0.2 }),
    ...temples.map((t) =>
      entry(`/temples/${t.slug}`, {
        lastModified: new Date(t.publishedAt),
        changeFrequency: "weekly",
        priority: 0.7,
      }),
    ),
    ...temples.map((t) =>
      entry(`/temples/${t.slug}/best-time-to-visit`, {
        lastModified: new Date(t.publishedAt),
        changeFrequency: "weekly",
        priority: 0.6,
      }),
    ),
  ];
}
