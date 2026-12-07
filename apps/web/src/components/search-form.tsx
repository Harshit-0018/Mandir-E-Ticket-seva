import { getI18n } from "@/lib/i18n";

/** Plain GET form: works without JavaScript and produces shareable URLs. */
export async function SearchForm({ defaultValue, compact }: { defaultValue?: string; compact?: boolean }) {
  const { t, lp } = await getI18n();
  return (
    <form
      action={lp("/temples")}
      method="get"
      role="search"
      className="flex w-full flex-col gap-2 sm:flex-row"
    >
      <label htmlFor={compact ? "q-compact" : "q"} className="sr-only">
        {t("web.searchLabel")}
      </label>
      <input
        id={compact ? "q-compact" : "q"}
        name="q"
        type="search"
        defaultValue={defaultValue}
        placeholder={t("web.searchPlaceholder")}
        maxLength={100}
        autoComplete="off"
        className="min-h-12 flex-1 rounded-xl border-2 border-border bg-surface px-4 text-base text-text placeholder:text-text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
      />
      <button
        type="submit"
        className="min-h-12 rounded-xl bg-primary px-6 font-medium text-on-primary hover:brightness-95"
      >
        {t("web.search")}
      </button>
    </form>
  );
}
