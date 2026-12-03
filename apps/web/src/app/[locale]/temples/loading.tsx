import { getT } from "@/lib/i18n";

/** Shown while temple pages load on a slow connection; shapes match the page so nothing jumps. */
export default async function Loading() {
  const t = await getT();
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6" aria-busy="true">
      <p role="status" className="sr-only">
        {t("common.loading")}
      </p>
      <div className="h-10 w-2/3 max-w-md animate-pulse rounded-md bg-surface-muted motion-reduce:animate-none" />
      <div className="h-5 w-full max-w-xl animate-pulse rounded-md bg-surface-muted motion-reduce:animate-none" />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <li key={i} className="h-64 animate-pulse rounded-lg bg-surface-muted motion-reduce:animate-none" />
        ))}
      </ul>
    </div>
  );
}
