import { getI18n } from "@/lib/i18n";

/** Plain GET form: works without JavaScript and produces shareable URLs. */
export async function SearchForm({
  defaultValue,
  compact,
  variant = "default",
}: {
  defaultValue?: string;
  compact?: boolean;
  /** "hero": the home page's pill-shaped search bar. */
  variant?: "default" | "hero";
}) {
  const { t, lp } = await getI18n();
  const id = compact ? "q-compact" : "q";
  if (variant === "hero")
    return (
      <form
        action={lp("/temples")}
        method="get"
        role="search"
        className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:gap-0 sm:rounded-full sm:border sm:border-border sm:bg-surface sm:p-1.5 sm:focus-within:border-primary"
      >
        <label htmlFor={id} className="sr-only">
          {t("web.searchLabel")}
        </label>
        <div className="relative flex flex-1 items-center">
          <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            className="pointer-events-none absolute left-4 text-text-muted"
          >
            <circle cx="11" cy="11" r="6.5" />
            <path d="M16 16l4.5 4.5" />
          </svg>
          <input
            id={id}
            name="q"
            type="search"
            defaultValue={defaultValue}
            placeholder={t("web.searchPlaceholder")}
            maxLength={100}
            autoComplete="off"
            className="min-h-13 w-full rounded-full border border-border bg-surface pr-4 pl-12 text-base text-text placeholder:text-text-muted focus:border-primary focus:outline-none sm:min-h-12 sm:border-0 sm:bg-transparent"
          />
        </div>
        <button
          type="submit"
          className="min-h-12 rounded-full bg-primary px-7 font-semibold text-on-primary transition-colors hover:bg-primary-hover"
        >
          {t("web.search")}
        </button>
      </form>
    );
  return (
    <form
      action={lp("/temples")}
      method="get"
      role="search"
      className="flex w-full flex-col gap-2 sm:flex-row"
    >
      <label htmlFor={id} className="sr-only">
        {t("web.searchLabel")}
      </label>
      <input
        id={id}
        name="q"
        type="search"
        defaultValue={defaultValue}
        placeholder={t("web.searchPlaceholder")}
        maxLength={100}
        autoComplete="off"
        className="min-h-12 flex-1 rounded-md border border-border bg-surface px-4 text-base text-text placeholder:text-text-muted focus:border-primary focus:outline-none"
      />
      <button
        type="submit"
        className="min-h-12 rounded-md bg-primary px-6 font-semibold text-on-primary transition-colors hover:bg-primary-hover"
      >
        {t("web.search")}
      </button>
    </form>
  );
}
