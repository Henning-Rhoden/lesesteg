import type { InterfaceLanguage } from "./i18n";

export const SETTINGS_KEY = "lesestegSettings";

export type TargetMode = "system" | "fixed";
export type TranslationMode = "inline" | "replace";
export type SiteMode = "all" | "allowlist";

export interface Settings {
  enabled: boolean;
  interfaceLanguage: InterfaceLanguage;
  cloudFallback: boolean;
  targetMode: TargetMode;
  targetLanguage: string;
  translationMode: TranslationMode;
  excludedLanguages: string[];
  blockedDomains: string[];
  domainExceptions: string[];
  allowedDomains: string[];
  siteMode: SiteMode;
  confidenceThreshold: number;
  appearance: {
    color: string;
    italic: boolean;
    divider: boolean;
    frame: boolean;
  };
}

export type SettingsPatch = Omit<Partial<Settings>, "appearance"> & { appearance?: Partial<Settings["appearance"]> };

export const DEFAULT_SETTINGS: Settings = {
  enabled: true,
  interfaceLanguage: "auto",
  cloudFallback: false,
  targetMode: "system",
  targetLanguage: "de",
  translationMode: "inline",
  excludedLanguages: [],
  blockedDomains: [],
  domainExceptions: [],
  allowedDomains: [],
  siteMode: "all",
  confidenceThreshold: 0.64,
  appearance: {
    color: "#52745f",
    italic: false,
    divider: true,
    frame: false,
  },
};

// Canonicalize hostnames consistently with the browser URL parser (IDNA and IPv6).
// Existing 1.2 rules that already lost "www." cannot be automatically reconstructed.
export function cleanDomain(value: string): string {
  const input = value.trim();
  if (!input || /\s/.test(input) || (/^[a-z][a-z0-9+.-]*:\/\//i.test(input) && !/^https?:\/\//i.test(input))) return "";
  try {
    const parsed = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
    if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) return "";
    const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
    if (host.startsWith("[")) return host.endsWith("]") ? host : "";
    if (
      host.length > 253 ||
      !host ||
      host.split(".").some((part) => !part || part.length > 63 || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(part))
    )
      return "";
    return host;
  } catch {
    return "";
  }
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map((item) => String(item).trim().toLowerCase()).filter(Boolean))];
}

export function normalizeSettings(value: unknown): Settings {
  const input = (value && typeof value === "object" ? value : {}) as Partial<Settings>;
  const appearance = (input.appearance ?? {}) as Partial<Settings["appearance"]>;
  const color = /^#[0-9a-f]{6}$/i.test(appearance.color ?? "") ? appearance.color! : DEFAULT_SETTINGS.appearance.color;

  return {
    enabled: input.enabled !== false,
    interfaceLanguage:
      input.interfaceLanguage === "de" || input.interfaceLanguage === "en" ? input.interfaceLanguage : "auto",
    cloudFallback: input.cloudFallback === true,
    targetMode: input.targetMode === "fixed" ? "fixed" : "system",
    targetLanguage: normalizeLanguage(input.targetLanguage || DEFAULT_SETTINGS.targetLanguage),
    translationMode: input.translationMode === "replace" ? "replace" : "inline",
    excludedLanguages: stringList(input.excludedLanguages).map(normalizeLanguage),
    blockedDomains: [...new Set(stringList(input.blockedDomains).map(cleanDomain).filter(Boolean))],
    domainExceptions: [...new Set(stringList(input.domainExceptions).map(cleanDomain).filter(Boolean))],
    allowedDomains: [...new Set(stringList(input.allowedDomains).map(cleanDomain).filter(Boolean))],
    siteMode: input.siteMode === "allowlist" ? "allowlist" : "all",
    confidenceThreshold:
      typeof input.confidenceThreshold === "number" && Number.isFinite(input.confidenceThreshold)
        ? Math.min(0.95, Math.max(0.35, input.confidenceThreshold))
        : DEFAULT_SETTINGS.confidenceThreshold,
    appearance: {
      color,
      italic: appearance.italic === true,
      divider: appearance.divider !== false,
      frame: appearance.frame === true,
    },
  };
}

export function normalizeLanguage(value: string): string {
  const locale = String(value || "de")
    .trim()
    .replace(/_/g, "-");
  if (/^zh-(?:hant|tw|hk|mo)(?:-|$)/i.test(locale)) return "zh-Hant";
  return locale.split("-")[0].toLowerCase() || "de";
}

export function languagesEqual(first: string, second: string): boolean {
  const a = normalizeLanguage(first);
  const b = normalizeLanguage(second);
  const chineseScript = (language: string) => language === "zh" || language === "zh-Hant";
  return a === b || (chineseScript(a) && chineseScript(b));
}

export function domainMatches(hostname: string, domain: string): boolean {
  const host = cleanDomain(hostname);
  const rule = cleanDomain(domain);
  return Boolean(rule) && (host === rule || host.endsWith(`.${rule}`));
}

// More-specific rules win; a tie remains blocked. This allows one subdomain
// without silently deleting a broader parent-domain restriction.
export function isDomainAllowed(settings: Settings, hostname: string): boolean {
  const host = cleanDomain(hostname);
  const longest = (rules: string[]) =>
    rules
      .filter((domain) => domainMatches(host, domain))
      .reduce((max, domain) => Math.max(max, cleanDomain(domain).length), 0);
  const blocked = longest(settings.blockedDomains);
  const exception = longest(settings.domainExceptions);
  if (blocked && blocked >= exception) return false;
  if (settings.siteMode === "allowlist") return longest(settings.allowedDomains) > 0;
  return true;
}

export function toggleDomain(settings: Settings, hostname: string): Settings {
  const host = cleanDomain(hostname);
  if (!host) return settings;
  if (isDomainAllowed(settings, host)) {
    return normalizeSettings({
      ...settings,
      blockedDomains: [...settings.blockedDomains, host],
      domainExceptions: settings.domainExceptions.filter((rule) => !domainMatches(rule, host)),
    });
  }
  const blockedDomains = settings.blockedDomains.filter((rule) => cleanDomain(rule) !== host);
  const hasParentBlock = blockedDomains.some((rule) => domainMatches(host, rule));
  return normalizeSettings({
    ...settings,
    blockedDomains,
    domainExceptions: hasParentBlock ? [...settings.domainExceptions, host] : settings.domainExceptions,
    allowedDomains: settings.siteMode === "allowlist" ? [...settings.allowedDomains, host] : settings.allowedDomains,
  });
}
