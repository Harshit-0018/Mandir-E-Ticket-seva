import type { CrowdOutlook } from "@mds/contracts";
import { api } from "./session";

// No completed cache. A detail view can join a card's in-flight read of the same public outlook.
const pending = new Map<string, Promise<CrowdOutlook>>();
export function requestOutlook(slug: string) {
  const active = pending.get(slug);
  if (active) return active;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  const result = api
    .GET("/v1/catalog/temples/{slug}/crowd/outlook", {
      params: { path: { slug } },
      signal: controller.signal,
    })
    .then(({ data }) => {
      if (!data) throw new Error("No outlook");
      return data as CrowdOutlook;
    })
    .finally(() => {
      clearTimeout(timer);
      pending.delete(slug);
    });
  pending.set(slug, result);
  return result;
}
