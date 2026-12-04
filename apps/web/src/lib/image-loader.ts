"use client";

/**
 * Photos come only from Wikimedia Commons (ADR-028) and are loaded by the browser straight from
 * upload.wikimedia.org, sized by Commons' own thumbnailer. Commons serves only standard thumbnail widths, so
 * we pick the smallest standard width that covers the request, up to the 1280px we store. Small originals
 * (stored without /thumb/) are served as they are.
 */
const COMMONS_WIDTHS = [120, 250, 330, 500, 960, 1280] as const;
const THUMB = /^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/thumb\/.+\/)\d+px-([^/]+)$/;

export function commonsWidth(width: number): number {
  return COMMONS_WIDTHS.find((w) => w >= width) ?? 1280;
}

export default function commonsLoader({ src, width }: { src: string; width: number; quality?: number }) {
  const m = THUMB.exec(src);
  return m ? `${m[1]}${commonsWidth(width)}px-${m[2]}` : src;
}
