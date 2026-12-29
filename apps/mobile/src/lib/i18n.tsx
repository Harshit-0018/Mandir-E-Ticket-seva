import { createTranslator, INTL_LOCALE, isLocale, type Locale, type Translator } from "@mds/i18n";
import { getLocales } from "expo-localization";
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState, useRef } from "react";
import { loadLanguageFonts } from "./language-fonts";
import { store } from "./storage";
import { setFontLocale } from "./theme";

const KEY = "mds.locale";

interface I18n {
  ready: boolean;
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
  const [{ locale, ready, loaded }, setState] = useState(() => ({
    locale: deviceLocale(),
    ready: false,
    loaded: false,
  }));
  const version = useRef(0);
  useEffect(() => {
    const id = ++version.current;
    void store
      .getJson<string>(KEY)
      .catch(() => null)
      .then(async (saved) => {
        const next = isLocale(saved) ? saved : deviceLocale();
        const ok = await loadLanguageFonts(next);
        if (version.current === id) setState({ locale: next, ready: true, loaded: ok });
      });
    return () => {
      version.current++;
    };
  }, []);
  setFontLocale(locale, loaded);
  const value = useMemo<I18n>(
    () => ({
      locale,
      ready,
      intl: INTL_LOCALE[locale],
      t: createTranslator(locale),
      setLocale: (next) => {
        const id = ++version.current;
        void loadLanguageFonts(next).then((ok) => {
          if (id !== version.current) return;
          setState({ locale: next, ready: true, loaded: ok });
          void store.setJson(KEY, next);
        });
      },
    }),
    [locale, ready],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const v = useContext(Ctx);
  if (!v) throw new Error("useI18n outside I18nProvider");
  return v;
}
