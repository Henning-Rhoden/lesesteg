import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { de, en, type MessageKey } from "./i18n/messages";

export type LanguageSetting = "auto" | "de" | "en";
export type Locale = "de" | "en";

const STORAGE_KEY = "lingolens-language";
const MESSAGES = { de, en } as const;

function browserLocale(): Locale {
  return /^de(?:[-_]|$)/i.test(navigator.language) ? "de" : "en";
}

function readSetting(): LanguageSetting {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === "de" || value === "en" || value === "auto" ? value : "auto";
  } catch {
    return "auto";
  }
}

interface LanguageContextValue {
  setting: LanguageSetting;
  locale: Locale;
  setLanguage: (value: LanguageSetting) => void;
  t: (key: MessageKey, values?: Record<string, string | number>) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [setting, setSetting] = useState<LanguageSetting>(readSetting);
  const locale: Locale = setting === "auto" ? browserLocale() : setting;

  const setLanguage = useCallback((value: LanguageSetting) => {
    setSetting(value);
    try {
      localStorage.setItem(STORAGE_KEY, value);
    } catch {
      /* Storage may be unavailable; the in-memory choice still works. */
    }
  }, []);

  const t = useCallback(
    (key: MessageKey, values?: Record<string, string | number>) => {
      const template = MESSAGES[locale][key] ?? MESSAGES.en[key];
      if (!values) return template;
      return template.replace(/\{(\w+)\}/g, (match, name: string) =>
        Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : match,
      );
    },
    [locale],
  );

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = t("pageTitle");
    document.querySelector('meta[name="description"]')?.setAttribute("content", t("pageDescription"));
  }, [locale, t]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) setSetting(readSetting());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const value = useMemo(() => ({ setting, locale, setLanguage, t }), [setting, locale, setLanguage, t]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const value = useContext(LanguageContext);
  if (!value) throw new Error("useLanguage must be used within LanguageProvider");
  return value;
}
