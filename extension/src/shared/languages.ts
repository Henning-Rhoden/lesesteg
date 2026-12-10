import { t, type Locale } from "./i18n";
import { normalizeLanguage } from "./settings";

export const LANGUAGE_CODES = ["de", "en", "es", "fr", "it", "pt", "nl", "ru", "ja", "zh", "ar"] as const;

export function languageName(code: string, locale: Locale): string {
  const normalized = normalizeLanguage(code);
  try {
    return new Intl.DisplayNames([locale], { type: "language" }).of(normalized) ?? normalized.toUpperCase();
  } catch {
    return normalized.toUpperCase();
  }
}

export function fillLanguageSelect(
  select: HTMLSelectElement,
  locale: Locale,
  options: { includeAuto?: boolean; includeSystem?: boolean; selected?: string } = {},
): void {
  const selected = options.selected ?? select.value;
  const entries: Array<[string, string]> = [];
  if (options.includeAuto) entries.push(["auto", t(locale, "sourceAuto")]);
  if (options.includeSystem) entries.push(["system", t(locale, "targetSystem")]);
  for (const code of LANGUAGE_CODES) entries.push([code, languageName(code, locale)]);
  select.replaceChildren(
    ...entries.map(([value, label]) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      return option;
    }),
  );
  if (entries.some(([value]) => value === selected)) select.value = selected;
}
