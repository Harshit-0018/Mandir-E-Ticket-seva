"use client";

import { createContext, type ReactNode, useCallback, useContext, useMemo } from "react";
import type { Locale } from "@mds/i18n";
import { type Messages, type Translator, translatorFrom } from "@mds/i18n/runtime";
import { localePath } from "./locale";

const LocaleContext = createContext<{ locale: Locale; messages: Messages }>({ locale: "en", messages: {} });

/** The page language and its website messages (sent by the server, so no catalogue ships in JavaScript). */
export function LocaleProvider({
  locale,
  messages,
  children,
}: {
  locale: Locale;
  messages: Messages;
  children: ReactNode;
}) {
  const value = useMemo(() => ({ locale, messages }), [locale, messages]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): Locale {
  return useContext(LocaleContext).locale;
}

export function useT(): Translator {
  const { messages } = useContext(LocaleContext);
  return useMemo(() => translatorFrom(messages), [messages]);
}

/** Builds website paths in the page's language. */
export function useLocalePath(): (path: string) => string {
  const locale = useLocale();
  return useCallback((path: string) => localePath(locale, path), [locale]);
}
