import { isMessageKey, MESSAGES, type Locale, type MessageKey } from "./messages";

export type InterfaceLanguage = "auto" | "de" | "en";
export type { Locale, MessageKey };

export function resolveInterfaceLanguage(value: unknown, browserLanguage: string): Locale {
  if (value === "de" || value === "en") return value;
  return /^de(?:[-_]|$)/i.test(browserLanguage) ? "de" : "en";
}

export function t(locale: Locale, key: MessageKey, values?: Record<string, string | number>): string {
  const template = MESSAGES[locale][key] ?? MESSAGES.en[key] ?? key;
  if (!values) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : match,
  );
}

const attributeKeys = [
  ["data-i18n-aria-label", "aria-label"],
  ["data-i18n-placeholder", "placeholder"],
  ["data-i18n-title", "title"],
] as const;
const selector = ["[data-i18n]", ...attributeKeys.map(([dataAttribute]) => `[${dataAttribute}]`)].join(", ");

export function localizeElement(locale: Locale, root: ParentNode): void {
  const elements = [...root.querySelectorAll<HTMLElement>(selector)];
  if (root instanceof Element && root.matches(selector)) elements.unshift(root as HTMLElement);
  for (const element of elements) {
    const textKey = element.dataset.i18n;
    if (textKey && isMessageKey(textKey)) {
      if (element.childElementCount === 0) element.textContent = t(locale, textKey);
      else console.warn(`LingoLens i18n: text key "${textKey}" is on an element with child elements; skipped.`);
    }
    for (const [dataAttribute, attribute] of attributeKeys) {
      const key = element.getAttribute(dataAttribute);
      if (key && isMessageKey(key)) element.setAttribute(attribute, t(locale, key));
    }
  }
}

export function applyDocumentLocale(locale: Locale): void {
  document.documentElement.lang = locale;
  localizeElement(locale, document);
}
