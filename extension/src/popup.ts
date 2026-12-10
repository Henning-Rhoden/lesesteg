import "./popup.css";
// Keep Chrome's action popup at its preferred width; an opened popup page in a
// tab can reflow to a narrow viewport. Start in native mode to avoid Chrome's
// small initial viewport shrinking the native popup during intrinsic sizing.
try {
  if (!chrome.extension.getViews({ type: "popup" }).includes(window))
    document.documentElement.classList.remove("native-popup");
} catch {
  /* Keep the safe native width if context detection is unavailable. */
}
import {
  DEFAULT_SETTINGS,
  cleanDomain,
  domainMatches,
  isDomainAllowed,
  normalizeLanguage,
  normalizeSettings,
  SETTINGS_KEY,
} from "./shared/settings";
import { localizeError, type ErrorPayload } from "./shared/errors";
import { applyDocumentLocale, resolveInterfaceLanguage, t, type Locale } from "./shared/i18n";
import { fillLanguageSelect, languageName } from "./shared/languages";

const enabledToggle = document.querySelector<HTMLInputElement>("#enabled-toggle")!;
const targetMode = document.querySelector<HTMLSelectElement>("#target-mode")!;
const translationMode = document.querySelector<HTMLSelectElement>("#translation-mode")!;
const currentHostText = document.querySelector<HTMLElement>("#current-host")!;
const enabledCopy = document.querySelector<HTMLElement>("#enabled-copy")!;
const siteRuleTitle = document.querySelector<HTMLElement>("#site-rule-title")!;
const siteRuleCopy = document.querySelector<HTMLElement>("#site-rule-copy")!;
const siteRuleButton = document.querySelector<HTMLButtonElement>("#site-rule-button")!;
const status = document.querySelector<HTMLElement>("#popup-status")!;
const siteModeControl = document.querySelector<HTMLSelectElement>("#popup-site-mode")!;
const blockedControl = document.querySelector<HTMLTextAreaElement>("#popup-blocked-domains")!;
const exceptionControl = document.querySelector<HTMLTextAreaElement>("#popup-domain-exceptions")!;
const domainError = document.querySelector<HTMLElement>("#popup-domain-error")!;
const allowedControl = document.querySelector<HTMLTextAreaElement>("#popup-allowed-domains")!;
let settings = DEFAULT_SETTINGS;
let hostname = "";
let ready = false;
let locale: Locale = "en";
let appliedLocale: Locale | undefined;
let languageSelectLocale: Locale | undefined;
const dirty = new Map<HTMLElement, number>();
const baselines = new Map<HTMLElement, unknown>();
const saveDomainRules = document.querySelector<HTMLButtonElement>("#save-domain-rules")!;
const domainControls = [siteModeControl, blockedControl, exceptionControl, allowedControl];
for (const control of domainControls) {
  const mark = () => {
    if (!dirty.has(control))
      baselines.set(
        control,
        control === siteModeControl
          ? settings.siteMode
          : control === blockedControl
            ? [...settings.blockedDomains]
            : control === exceptionControl
              ? [...settings.domainExceptions]
              : [...settings.allowedDomains],
      );
    dirty.set(control, (dirty.get(control) ?? 0) + 1);
  };
  control.addEventListener("input", mark);
  control.addEventListener("change", mark);
}

async function activeTabHost(): Promise<string> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return "";
    const response = (await chrome.tabs.sendMessage(tab.id, { type: "GET_HOST" })) as { hostname?: unknown };
    return typeof response?.hostname === "string" ? response.hostname : "";
  } catch {
    return "";
  }
}
function ensureLocale(): void {
  locale = resolveInterfaceLanguage(settings.interfaceLanguage, chrome.i18n.getUILanguage());
  if (appliedLocale === locale) return;
  appliedLocale = locale;
  languageSelectLocale = undefined;
  applyDocumentLocale(locale);
  document.title = t(locale, "appName");
}
function renderTargetOptions(target: string): void {
  if (languageSelectLocale !== locale) {
    fillLanguageSelect(targetMode, locale, { includeSystem: true, selected: target });
    languageSelectLocale = locale;
  }
  if (![...targetMode.options].some((option) => option.value === target)) {
    const option = document.createElement("option");
    option.value = target;
    option.textContent = languageName(target, locale);
    targetMode.append(option);
  }
  targetMode.value = target;
}
function render(): void {
  ensureLocale();
  if (document.activeElement !== siteModeControl && !dirty.has(siteModeControl))
    siteModeControl.value = settings.siteMode;
  if (document.activeElement !== blockedControl && !dirty.has(blockedControl))
    blockedControl.value = settings.blockedDomains.join("\n");
  if (document.activeElement !== exceptionControl && !dirty.has(exceptionControl))
    exceptionControl.value = settings.domainExceptions.join("\n");
  if (document.activeElement !== allowedControl && !dirty.has(allowedControl))
    allowedControl.value = settings.allowedDomains.join("\n");
  enabledToggle.checked = settings.enabled;
  const target = settings.targetMode === "system" ? "system" : settings.targetLanguage;
  renderTargetOptions(target);
  translationMode.value = settings.translationMode;
  enabledCopy.textContent = settings.enabled ? t(locale, "popupEnabledCopy") : t(locale, "popupPausedAll");
  currentHostText.textContent = hostname || t(locale, "popupUnavailableHere");
  siteRuleTitle.textContent = hostname || t(locale, "popupThisSite");
  siteRuleButton.disabled = !ready || !hostname;
  if (!hostname) {
    siteRuleCopy.textContent = t(locale, "popupNoDomainRule");
    siteRuleButton.textContent = t(locale, "popupUnavailable");
    return;
  }
  const blocked = !isDomainAllowed({ ...settings, siteMode: "all" }, hostname);
  const allowed = settings.allowedDomains.some((domain) => domainMatches(hostname, domain));
  if (settings.siteMode === "allowlist" && !allowed && !blocked) {
    siteRuleCopy.textContent = t(locale, "popupNotAllowlisted");
    siteRuleButton.textContent = t(locale, "popupAllow");
  } else if (blocked) {
    siteRuleCopy.textContent = t(locale, "popupPausedHere");
    siteRuleButton.textContent = t(locale, "popupActivate");
  } else if (!settings.enabled) {
    siteRuleCopy.textContent = t(locale, "popupGloballyPaused");
    siteRuleButton.textContent = t(locale, "popupBlockSite");
  } else {
    siteRuleCopy.textContent = t(locale, "popupActiveHere");
    siteRuleButton.textContent = t(locale, "popupPause");
  }
}
async function send(message: object): Promise<boolean> {
  let success = false;
  status.textContent = t(locale, "popupSaving");
  try {
    const response = (await chrome.runtime.sendMessage(message)) as { settings?: unknown } & ErrorPayload;
    if (response.error || response.errorCode) throw new Error(localizeError(locale, response));
    settings = normalizeSettings(response.settings);
    status.textContent = t(locale, "popupSaved");
    success = true;
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : t(locale, "popupSaveFailed");
    try {
      const stored = await chrome.storage.sync.get(SETTINGS_KEY);
      settings = normalizeSettings(stored[SETTINGS_KEY]);
    } catch {
      /* preserve UI */
    }
  }
  render();
  return success;
}
enabledToggle.addEventListener(
  "change",
  () => void send({ type: "PATCH_SETTINGS", patch: { enabled: enabledToggle.checked } }),
);
targetMode.addEventListener("change", () => {
  const value = targetMode.value;
  void send({
    type: "PATCH_SETTINGS",
    patch:
      value === "system" ? { targetMode: "system" } : { targetMode: "fixed", targetLanguage: normalizeLanguage(value) },
  });
});
translationMode.addEventListener(
  "change",
  () => void send({ type: "PATCH_SETTINGS", patch: { translationMode: translationMode.value } }),
);
siteRuleButton.addEventListener("click", () => {
  if (hostname) void send({ type: "TOGGLE_SITE", hostname });
});
saveDomainRules.addEventListener("click", () => {
  const list = (value: string) =>
    value
      .split(/[\n,]/)
      .map((item) => item.trim())
      .filter(Boolean);
  const invalid = [blockedControl, exceptionControl, allowedControl].filter((control) =>
    list(control.value).some((item) => !cleanDomain(item)),
  );
  for (const control of [blockedControl, exceptionControl, allowedControl])
    control.setAttribute("aria-invalid", String(invalid.includes(control)));
  domainError.hidden = invalid.length === 0;
  domainError.textContent = invalid.length ? t(locale, "popupInvalidDomainFields") : "";
  if (invalid.length) {
    status.textContent = t(locale, "popupInvalidDomainEntries");
    invalid[0].focus();
    return;
  }
  const versions = new Map(dirty);
  const patch: Record<string, unknown> = {};
  const expected: Record<string, unknown> = {};
  if (versions.has(siteModeControl)) expected.siteMode = baselines.get(siteModeControl);
  if (versions.has(blockedControl)) expected.blockedDomains = baselines.get(blockedControl);
  if (versions.has(exceptionControl)) expected.domainExceptions = baselines.get(exceptionControl);
  if (versions.has(allowedControl)) expected.allowedDomains = baselines.get(allowedControl);
  if (versions.has(siteModeControl)) patch.siteMode = siteModeControl.value === "allowlist" ? "allowlist" : "all";
  if (versions.has(blockedControl)) patch.blockedDomains = list(blockedControl.value);
  if (versions.has(exceptionControl)) patch.domainExceptions = list(exceptionControl.value);
  if (versions.has(allowedControl)) patch.allowedDomains = list(allowedControl.value);
  if (!Object.keys(patch).length) {
    status.textContent = t(locale, "popupNoChanges");
    return;
  }
  void send({ type: "PATCH_SETTINGS", patch, expected }).then((success) => {
    if (success)
      for (const [control, version] of versions)
        if (dirty.get(control) === version) {
          dirty.delete(control);
          baselines.delete(control);
        }
    render();
  });
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "sync" && changes[SETTINGS_KEY]) {
    settings = normalizeSettings(changes[SETTINGS_KEY].newValue);
    render();
  }
});
async function init(): Promise<void> {
  enabledToggle.disabled = targetMode.disabled = translationMode.disabled = true;
  siteModeControl.disabled =
    blockedControl.disabled =
    exceptionControl.disabled =
    allowedControl.disabled =
    saveDomainRules.disabled =
      true;
  try {
    hostname = await activeTabHost();
    const stored = await chrome.storage.sync.get(SETTINGS_KEY);
    settings = normalizeSettings(stored[SETTINGS_KEY]);
    ready = true;
    enabledToggle.disabled = targetMode.disabled = translationMode.disabled = false;
    siteModeControl.disabled =
      blockedControl.disabled =
      exceptionControl.disabled =
      allowedControl.disabled =
      saveDomainRules.disabled =
        false;
  } catch {
    ensureLocale();
    status.textContent = t(locale, "errorSettingsLoad");
  }
  render();
}
void init();
