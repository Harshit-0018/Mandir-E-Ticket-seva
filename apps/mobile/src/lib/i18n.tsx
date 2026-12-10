import { createTranslator, INTL_LOCALE, isLocale, type Locale, type Translator } from "@mds/i18n";
import { getLocales } from "expo-localization";
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from "react";
import { store } from "./storage";
import { setFontLocale } from "./theme";

const KEY = "mds.locale";

interface I18n {
  locale: Locale;
  intl: string;
  t: Translator;
  setLocale(l: Locale): void;
}

const Ctx = createContext<I18n | null>(null);

/** The phone's language when we have it (Hindi or English), until the person chooses one in the app. */
function deviceLocale(): Locale {
  const code = getLocales()[0]?.languageCode;
  return isLocale(code) ? code : "en";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(deviceLocale);
  useEffect(() => {
    void store.getJson<string>(KEY).then((saved) => isLocale(saved) && setLocaleState(saved));
  }, []);
  // Set before children render so every text style picks this language's font files.
  setFontLocale(locale);
  const value = useMemo<I18n>(
    () => ({
      locale,
      intl: INTL_LOCALE[locale],
      t: createTranslator(locale),
      setLocale: (l) => {
        setLocaleState(l);
        void store.setJson(KEY, l);
      },
    }),
    [locale],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const v = useContext(Ctx);
  if (!v) throw new Error("useI18n outside I18nProvider");
  return v;
}
