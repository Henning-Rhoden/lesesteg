import { resolveInterfaceLanguage, type Locale } from "./i18n";
import { normalizeSettings, SETTINGS_KEY } from "./settings";

export async function storedInterfaceLanguage(): Promise<Locale> {
  try {
    const stored = await chrome.storage.sync.get(SETTINGS_KEY);
    return resolveInterfaceLanguage(
      normalizeSettings(stored[SETTINGS_KEY]).interfaceLanguage,
      chrome.i18n.getUILanguage(),
    );
  } catch {
    return resolveInterfaceLanguage("auto", chrome.i18n.getUILanguage());
  }
}
