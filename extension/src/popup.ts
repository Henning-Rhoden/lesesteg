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
  languageLabel,
  normalizeLanguage,
  normalizeSettings,
  SETTINGS_KEY,
} from "./shared/settings";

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
function ensureTargetOption(select: HTMLSelectElement, value: string): void {
  if ([...select.options].some((option) => option.value === value)) return;
  const option = document.createElement("option");
  option.value = value;
  option.textContent = languageLabel(value);
  select.append(option);
}
function render(): void {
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
  ensureTargetOption(targetMode, target);
  targetMode.value = target;
  translationMode.value = settings.translationMode;
  enabledCopy.textContent = settings.enabled ? "Fremde Sprachen erkennen" : "Auf allen Websites pausiert";
  currentHostText.textContent = hostname || "Auf dieser Seite nicht verfügbar";
  siteRuleTitle.textContent = hostname || "Diese Seite";
  siteRuleButton.disabled = !ready || !hostname;
  if (!hostname) {
    siteRuleCopy.textContent = "Keine Domainregel möglich";
    siteRuleButton.textContent = "Nicht verfügbar";
    return;
  }
  const blocked = !isDomainAllowed({ ...settings, siteMode: "all" }, hostname);
  const allowed = settings.allowedDomains.some((domain) => domainMatches(hostname, domain));
  if (settings.siteMode === "allowlist" && !allowed && !blocked) {
    siteRuleCopy.textContent = "Nicht auf der Freigabeliste";
    siteRuleButton.textContent = "Freigeben";
  } else if (blocked) {
    siteRuleCopy.textContent = "LingoLens ist hier pausiert";
    siteRuleButton.textContent = "Aktivieren";
  } else if (!settings.enabled) {
    siteRuleCopy.textContent = "Global pausiert";
    siteRuleButton.textContent = "Website sperren";
  } else {
    siteRuleCopy.textContent = "LingoLens ist hier aktiv";
    siteRuleButton.textContent = "Pausieren";
  }
}
async function send(message: object): Promise<boolean> {
  let success = false;
  status.textContent = "Wird gespeichert …";
  try {
    const response = (await chrome.runtime.sendMessage(message)) as { settings?: unknown; error?: string };
    if (response.error) throw new Error(response.error);
    settings = normalizeSettings(response.settings);
    status.textContent = "Gespeichert.";
    success = true;
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : "Speichern fehlgeschlagen. Bitte erneut versuchen.";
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
  domainError.textContent = invalid.length ? "Ungültige Domain. Bitte markierte Felder prüfen." : "";
  if (invalid.length) {
    status.textContent = "Ungültige Domain. Bitte Einträge prüfen.";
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
    status.textContent = "Keine Änderungen.";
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
    status.textContent = "Einstellungen konnten nicht geladen werden.";
  }
  render();
}
void init();
