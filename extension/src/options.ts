import "./options.css";
import {
  DEFAULT_SETTINGS,
  cleanDomain,
  normalizeLanguage,
  normalizeSettings,
  SETTINGS_KEY,
  type Settings,
  type SettingsPatch,
} from "./shared/settings";
import { localizeError, type ErrorPayload } from "./shared/errors";
import { applyDocumentLocale, resolveInterfaceLanguage, t, type Locale } from "./shared/i18n";
import { fillLanguageSelect, languageName } from "./shared/languages";

const form = document.querySelector<HTMLFormElement>("#settings-form")!;
const targetMode = document.querySelector<HTMLSelectElement>("#target-mode")!;
const translationMode = document.querySelector<HTMLSelectElement>("#translation-mode")!;
const threshold = document.querySelector<HTMLInputElement>("#threshold")!;
const thresholdValue = document.querySelector<HTMLElement>("#threshold-value")!;
const excludedLanguages = document.querySelector<HTMLInputElement>("#excluded-languages")!;
const siteMode = document.querySelector<HTMLSelectElement>("#site-mode")!;
const blockedDomains = document.querySelector<HTMLTextAreaElement>("#blocked-domains")!;
const domainExceptions = document.querySelector<HTMLTextAreaElement>("#domain-exceptions")!;
const allowedDomains = document.querySelector<HTMLTextAreaElement>("#allowed-domains")!;
const translationColor = document.querySelector<HTMLInputElement>("#translation-color")!;
const italic = document.querySelector<HTMLInputElement>("#italic")!;
const frame = document.querySelector<HTMLInputElement>("#frame")!;
const divider = document.querySelector<HTMLInputElement>("#divider")!;
const saveStatus = document.querySelector<HTMLElement>("#save-status")!;
const interfaceLanguage = document.querySelector<HTMLSelectElement>("#interface-language")!;
let currentSettings = DEFAULT_SETTINGS;
let saveSequence = 0;
let locale: Locale = "en";
let appliedLocale: Locale | undefined;
let languageSelectLocale: Locale | undefined;
const listBaselines = new WeakMap<Element, SettingsPatch>();
function listExpected(control: Element): SettingsPatch | undefined {
  return listBaselines.get(control);
}
for (const control of [excludedLanguages, blockedDomains, domainExceptions, allowedDomains]) {
  control.addEventListener("focus", () => {
    const key =
      control.id === "excluded-languages"
        ? "excludedLanguages"
        : control.id === "blocked-domains"
          ? "blockedDomains"
          : control.id === "domain-exceptions"
            ? "domainExceptions"
            : "allowedDomains";
    listBaselines.set(control, { [key]: [...currentSettings[key]] });
  });
}
function splitList(value: string): string[] {
  return value
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean);
}
function ensureLocale(): void {
  locale = resolveInterfaceLanguage(currentSettings.interfaceLanguage, chrome.i18n.getUILanguage());
  if (appliedLocale === locale) return;
  appliedLocale = locale;
  languageSelectLocale = undefined;
  applyDocumentLocale(locale);
  document.title = t(locale, "optionsPageTitle");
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
function render(settings: Settings): void {
  // Preserve only the field actively being edited; update all other fields.
  ensureLocale();
  if (document.activeElement !== targetMode) {
    const target = settings.targetMode === "system" ? "system" : settings.targetLanguage;
    renderTargetOptions(target);
  }
  if (document.activeElement !== interfaceLanguage) interfaceLanguage.value = settings.interfaceLanguage;
  if (document.activeElement !== translationMode) translationMode.value = settings.translationMode;
  if (document.activeElement !== threshold) threshold.value = String(Math.round(settings.confidenceThreshold * 100));
  thresholdValue.textContent = `${threshold.value}%`;
  if (document.activeElement !== excludedLanguages) excludedLanguages.value = settings.excludedLanguages.join(", ");
  if (document.activeElement !== siteMode) siteMode.value = settings.siteMode;
  if (document.activeElement !== blockedDomains) blockedDomains.value = settings.blockedDomains.join("\n");
  if (document.activeElement !== allowedDomains) allowedDomains.value = settings.allowedDomains.join("\n");
  if (document.activeElement !== domainExceptions) domainExceptions.value = settings.domainExceptions.join("\n");
  if (document.activeElement !== translationColor) translationColor.value = settings.appearance.color;
  if (document.activeElement !== italic) italic.checked = settings.appearance.italic;
  if (document.activeElement !== divider) divider.checked = settings.appearance.divider;
  if (document.activeElement !== frame) frame.checked = settings.appearance.frame;
}
function collectSettings(): Settings {
  const target = targetMode.value;
  return normalizeSettings({
    ...currentSettings,
    interfaceLanguage: interfaceLanguage.value as Settings["interfaceLanguage"],
    targetMode: target === "system" ? "system" : "fixed",
    targetLanguage: target === "system" ? currentSettings.targetLanguage : normalizeLanguage(target),
    translationMode: translationMode.value,
    confidenceThreshold: Number(threshold.value) / 100,
    excludedLanguages: splitList(excludedLanguages.value).map(normalizeLanguage),
    siteMode: siteMode.value,
    blockedDomains: splitList(blockedDomains.value),
    domainExceptions: splitList(domainExceptions.value),
    allowedDomains: splitList(allowedDomains.value),
    appearance: {
      color: translationColor.value,
      italic: italic.checked,
      divider: divider.checked,
      frame: frame.checked,
    },
  });
}
// Patch only the field the user changed, so another surface cannot silently
// lose unrelated updates. The explicit submit intentionally saves the form.
function patchFor(control: Element): SettingsPatch {
  const all = collectSettings();
  switch (control.id) {
    case "interface-language":
      return { interfaceLanguage: all.interfaceLanguage };
    case "target-mode":
      return all.targetMode === "system"
        ? { targetMode: "system" }
        : { targetMode: "fixed", targetLanguage: all.targetLanguage };
    case "translation-mode":
      return { translationMode: all.translationMode };
    case "threshold":
      return { confidenceThreshold: all.confidenceThreshold };
    case "excluded-languages":
      return { excludedLanguages: all.excludedLanguages };
    case "site-mode":
      return { siteMode: all.siteMode };
    case "blocked-domains":
      return { blockedDomains: all.blockedDomains };
    case "domain-exceptions":
      return { domainExceptions: all.domainExceptions };
    case "allowed-domains":
      return { allowedDomains: all.allowedDomains };
    case "translation-color":
      return { appearance: { color: all.appearance.color } };
    case "italic":
      return { appearance: { italic: all.appearance.italic } };
    case "frame":
      return { appearance: { frame: all.appearance.frame } };
    case "divider":
      return { appearance: { divider: all.appearance.divider } };
    default:
      return {};
  }
}
function fieldError(control: Element | undefined, message = ""): void {
  if (!(control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement)) return;
  const error = document.getElementById(`${control.id}-error`);
  if (!error) return;
  control.setAttribute("aria-invalid", String(Boolean(message)));
  error.textContent = message;
  error.hidden = !message;
}
async function save(patch: SettingsPatch, expected?: SettingsPatch, control?: Element): Promise<void> {
  const sequence = ++saveSequence;
  const originalValue =
    control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement ? control.value : undefined;
  const sameValue = () =>
    originalValue === undefined ||
    ((control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement) &&
      control.value === originalValue);
  saveStatus.textContent = t(locale, "optionsSaving");
  try {
    const response = (await chrome.runtime.sendMessage({ type: "PATCH_SETTINGS", patch, expected })) as {
      settings?: unknown;
    } & ErrorPayload;
    if (response.error || response.errorCode) throw new Error(localizeError(locale, response));
    currentSettings = normalizeSettings(response.settings);
    if (sameValue()) fieldError(control);
    if (sequence === saveSequence) saveStatus.textContent = t(locale, "optionsSaved");
  } catch (error) {
    const message = error instanceof Error ? error.message : t(locale, "optionsSaveFailed");
    if (sameValue()) fieldError(control, message);
    if (sequence === saveSequence) saveStatus.textContent = message;
  }
}
threshold.addEventListener("input", () => {
  thresholdValue.textContent = `${threshold.value}%`;
});
form.addEventListener("submit", (event) => {
  event.preventDefault();
  const active = document.activeElement;
  // A normal click has already emitted change on the blurred control. Enter in
  // a focused input may submit without blur, so save that field only.
  if (active && form.contains(active) && active.id !== "save-button") {
    if (
      [blockedDomains, domainExceptions, allowedDomains].includes(active as HTMLTextAreaElement) &&
      splitList((active as HTMLTextAreaElement).value).some((item) => !cleanDomain(item))
    ) {
      fieldError(active, t(locale, "optionsInvalidDomain"));
      saveStatus.textContent = t(locale, "optionsInvalidDomain");
      return;
    }
    fieldError(active);
    void save(patchFor(active), listExpected(active), active);
  }
});
for (const control of form.querySelectorAll("select, input, textarea")) {
  if (control.id === "deepl-plan" || control.id === "deepl-key") continue;
  control.addEventListener("change", () => {
    if (
      [blockedDomains, domainExceptions, allowedDomains].includes(control as HTMLTextAreaElement) &&
      splitList((control as HTMLTextAreaElement).value).some((item) => !cleanDomain(item))
    ) {
      fieldError(control, t(locale, "optionsInvalidDomain"));
      saveStatus.textContent = t(locale, "optionsInvalidDomain");
      return;
    }
    fieldError(control);
    void save(patchFor(control), listExpected(control), control);
  });
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "sync" || !changes[SETTINGS_KEY]) return;
  currentSettings = normalizeSettings(changes[SETTINGS_KEY].newValue);
  // Do not overwrite text actively being edited.
  render(currentSettings);
});
async function init(): Promise<void> {
  const controls = [
    ...form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | HTMLButtonElement>(
      "input, select, textarea, button",
    ),
  ];
  controls.forEach((control) => {
    control.disabled = true;
  });
  try {
    const stored = await chrome.storage.sync.get(SETTINGS_KEY);
    currentSettings = normalizeSettings(stored[SETTINGS_KEY]);
    render(currentSettings);
    const storedLocal = await chrome.storage.local.get(["deeplApiKey"]);
    document.querySelector<HTMLElement>("#deepl-status")!.textContent =
      currentSettings.cloudFallback && storedLocal.deeplApiKey
        ? t(locale, "optionsDeeplActive")
        : t(locale, "optionsDeeplDisabled");
  } catch {
    ensureLocale();
    saveStatus.textContent = t(locale, "errorSettingsLoad");
    return;
  }
  controls.forEach((control) => {
    control.disabled = false;
  });
}
void init();

const deeplKey = document.querySelector<HTMLInputElement>("#deepl-key")!;
const deeplPlan = document.querySelector<HTMLSelectElement>("#deepl-plan")!;
const deeplStatus = document.querySelector<HTMLElement>("#deepl-status")!;
const enableDeepl = document.querySelector<HTMLButtonElement>("#enable-deepl")!;
const disableDeepl = document.querySelector<HTMLButtonElement>("#disable-deepl")!;
const deeplOrigins = ["https://api-free.deepl.com/*", "https://api.deepl.com/*"];
let deeplGeneration = 0;
void chrome.storage.local
  .setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" })
  .then(() => chrome.storage.local.get(["deeplPlan", "deeplApiKey"]))
  .then((stored) => {
    deeplPlan.value = stored.deeplPlan === "pro" ? "pro" : "free";
    deeplStatus.textContent =
      currentSettings.cloudFallback && stored.deeplApiKey
        ? t(locale, "optionsDeeplActive")
        : t(locale, "optionsDeeplDisabled");
  })
  .catch(() => {
    deeplStatus.textContent = t(locale, "optionsDeeplStorageUnavailable");
    enableDeepl.disabled = true;
  });
enableDeepl.addEventListener("click", () => {
  const key = deeplKey.value.trim();
  const plan = deeplPlan.value === "pro" ? "pro" : "free";
  if (!key || /[\r\n]/.test(key)) {
    deeplStatus.textContent = t(locale, "optionsDeeplKeyInvalid");
    return;
  }
  const origin = plan === "pro" ? deeplOrigins[1] : deeplOrigins[0];
  const generation = ++deeplGeneration;
  deeplStatus.textContent = t(locale, "optionsDeeplPermissionRequesting");
  // Request optional permissions directly in the user gesture.
  void chrome.permissions
    .request({ origins: [origin] })
    .then(async (granted) => {
      if (generation !== deeplGeneration) return;
      if (!granted) throw new Error(t(locale, "optionsDeeplPermissionDenied"));
      await chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
      if (generation !== deeplGeneration) return;
      await chrome.storage.local.set({ deeplApiKey: key, deeplPlan: plan });
      if (generation !== deeplGeneration) {
        await chrome.storage.local.remove(["deeplApiKey", "deeplPlan"]);
        await chrome.permissions.remove({ origins: [origin] }).catch(() => false);
        return;
      }
      const response = (await chrome.runtime.sendMessage({
        type: "PATCH_SETTINGS",
        patch: { cloudFallback: true },
      })) as { settings?: unknown } & ErrorPayload;
      if (response.error || response.errorCode) {
        await chrome.storage.local.remove(["deeplApiKey", "deeplPlan"]);
        await chrome.permissions.remove({ origins: [origin] }).catch(() => false);
        throw new Error(localizeError(locale, response));
      }
      if (generation !== deeplGeneration) {
        await chrome.runtime.sendMessage({ type: "PATCH_SETTINGS", patch: { cloudFallback: false } });
        await chrome.storage.local.remove(["deeplApiKey", "deeplPlan"]);
        return;
      }
      currentSettings = normalizeSettings(response.settings);
      deeplKey.value = "";
      deeplStatus.textContent = t(locale, "optionsDeeplEnabled");
    })
    .catch((error: unknown) => {
      if (generation === deeplGeneration)
        deeplStatus.textContent = error instanceof Error ? error.message : t(locale, "optionsDeeplEnableFailed");
    });
});
disableDeepl.addEventListener("click", () => {
  deeplGeneration += 1;
  void (async () => {
    const response = (await chrome.runtime.sendMessage({
      type: "PATCH_SETTINGS",
      patch: { cloudFallback: false },
    })) as { settings?: unknown } & ErrorPayload;
    if (response.error || response.errorCode) throw new Error(localizeError(locale, response));
    currentSettings = normalizeSettings(response.settings);
    await chrome.storage.local.remove(["deeplApiKey", "deeplPlan"]);
    let permissionRemoved = true;
    for (const origin of deeplOrigins) {
      try {
        if (await chrome.permissions.contains({ origins: [origin] })) {
          if (!(await chrome.permissions.remove({ origins: [origin] }))) permissionRemoved = false;
        }
      } catch {
        permissionRemoved = false;
      }
    }
    deeplKey.value = "";
    deeplStatus.textContent = permissionRemoved
      ? t(locale, "optionsDeeplDisabledClean")
      : t(locale, "optionsDeeplDisabledPermission");
  })().catch(() => {
    deeplStatus.textContent = t(locale, "optionsDeeplDisableFailed");
  });
});
