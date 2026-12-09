import { createContext, useContext, useEffect, type ReactNode } from "react";
import type { AppLanguage } from "../types";

export const LANGUAGE_OPTIONS: { id: AppLanguage; label: string; native: string }[] = [
  { id: "fr", label: "Français", native: "FR" },
  { id: "en", label: "English", native: "EN" },
];

export const LOCALE_BY_LANG: Record<AppLanguage, string> = {
  fr: "fr-FR",
  en: "en-US",
};

export function detectSystemLanguage(): AppLanguage {
  if (typeof navigator === "undefined") return "en";
  const candidates: string[] = [
    ...(Array.isArray(navigator.languages) ? navigator.languages : []),
    navigator.language || "",
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().locale || ""
      : "",
  ];
  for (const raw of candidates) {
    const code = raw.trim().toLowerCase().split(/[-_]/)[0];
    if (code === "fr" || code === "en") {
      return code;
    }
  }
  return "en";
}

let activeLang: AppLanguage = detectSystemLanguage();

export function normalizeLang(raw?: string | null): AppLanguage {
  const clean = raw?.trim().toLowerCase();
  if (clean === "fr" || clean === "en") {
    return clean;
  }
  return detectSystemLanguage();
}

export function getActiveLanguage(): AppLanguage {
  return activeLang;
}

export function setActiveLanguage(lang: AppLanguage) {
  activeLang = normalizeLang(lang);
}

export function pickText(lang: AppLanguage, fr: string, en: string): string {
  return lang === "en" ? en : fr;
}

interface I18nContextValue {
  lang: AppLanguage;
  locale: string;
  pick: (fr: string, en: string) => string;
}

const initialSystemLang = detectSystemLanguage();

const I18nContext = createContext<I18nContextValue>({
  lang: initialSystemLang,
  locale: LOCALE_BY_LANG[initialSystemLang],
  pick: (fr, en) => pickText(initialSystemLang, fr, en),
});

export function I18nProvider({
  language,
  children,
}: {
  language?: string | null;
  children: ReactNode;
}) {
  const lang = normalizeLang(language);
  setActiveLanguage(lang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const value: I18nContextValue = {
    lang,
    locale: LOCALE_BY_LANG[lang],
    pick: (fr, en) => pickText(lang, fr, en),
  };

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
