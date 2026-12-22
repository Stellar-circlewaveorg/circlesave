"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import en from "@/messages/en.json";
import fr from "@/messages/fr.json";

export type Messages = typeof en;
export type Locale = "en" | "fr";

/**
 * Languages offered. `reviewed: false` means a native speaker has not yet
 * checked the translation, and the app says so wherever it is offered.
 */
export const LOCALES: { code: Locale; reviewed: boolean }[] = [
  { code: "en", reviewed: true },
  { code: "fr", reviewed: false },
];

const MESSAGES: Record<Locale, Messages> = { en, fr: fr as Messages };

type Section = keyof Messages;
type Key<S extends Section> = keyof Messages[S] & string;
export type MessageKey = { [S in Section]: `${S}.${Key<S>}` }[Section];

export function translate(locale: Locale, key: MessageKey, vars?: Record<string, string | number>): string {
  const [section, name] = key.split(".") as [Section, string];
  const table = MESSAGES[locale][section] as Record<string, string>;
  const fallback = MESSAGES.en[section] as Record<string, string>;
  const text = table[name] ?? fallback[name] ?? key;
  return text.replace(/\{(\w+)\}/g, (_, v: string) => (vars && v in vars ? String(vars[v]) : `{${v}}`));
}

interface I18n {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
  /** Format a unix time in the user's language. */
  date: (unix: number, withTime?: boolean) => string;
}

const Ctx = createContext<I18n | null>(null);
const STORAGE_KEY = "circlesave.locale";

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    // Restoring a saved preference after hydration; the server always renders English.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved === "en" || saved === "fr") setLocaleState(saved);
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((l: Locale) => {
    localStorage.setItem(STORAGE_KEY, l);
    setLocaleState(l);
  }, []);

  const value = useMemo<I18n>(
    () => ({
      locale,
      setLocale,
      t: (key, vars) => translate(locale, key, vars),
      date: (unix, withTime = true) =>
        new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", {
          dateStyle: "medium",
          ...(withTime ? { timeStyle: "short" } : {}),
        }).format(new Date(unix * 1000)),
    }),
    [locale, setLocale],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const v = useContext(Ctx);
  if (!v) throw new Error("useI18n outside I18nProvider");
  return v;
}
