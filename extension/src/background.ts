import {
  DEFAULT_SETTINGS,
  cleanDomain,
  isDomainAllowed,
  normalizeLanguage,
  normalizeSettings,
  toggleDomain,
  SETTINGS_KEY,
  type Settings,
  type SettingsPatch,
} from "./shared/settings";

// Restrict local secrets to trusted extension pages and the service worker.
void chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" }).catch(() => {});

// Serialize read/modify/write operations in the service worker so popup and options
// do not overwrite unrelated changes made by one another.
let updateQueue: Promise<void> = Promise.resolve();
async function getSettings(): Promise<Settings> {
  const stored = await chrome.storage.sync.get(SETTINGS_KEY);
  return normalizeSettings(stored[SETTINGS_KEY]);
}
function enqueueUpdate(update: (current: Settings) => Settings): Promise<Settings> {
  let resolveResult!: (settings: Settings) => void;
  let rejectResult!: (error: unknown) => void;
  const result = new Promise<Settings>((resolve, reject) => {
    resolveResult = resolve;
    rejectResult = reject;
  });
  updateQueue = updateQueue.then(async () => {
    try {
      const next = normalizeSettings(update(await getSettings()));
      await chrome.storage.sync.set({ [SETTINGS_KEY]: next });
      resolveResult(next);
    } catch (error) {
      rejectResult(error);
    }
  });
  return result;
}

chrome.runtime.onInstalled.addListener(() => {
  void enqueueUpdate((current) => current).catch((error) =>
    console.error("LingoLens settings initialization failed", error),
  );
});

type DeepLJob = {
  id: string;
  text: string;
  source: string;
  target: string;
  sourceUrl: string;
  tabId: number;
  frameId: number;
  created: number;
  confirmationTab?: number;
};
const JOB_PREFIX = "deeplJob:";
const JOB_TTL = 120_000;
const busyJobs = new Set<string>();

async function jobStillAllowed(job: DeepLJob): Promise<void> {
  const settings = await getSettings();
  const url = new URL(job.sourceUrl);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    !settings.enabled ||
    !settings.cloudFallback ||
    !isDomainAllowed(settings, url.hostname) ||
    settings.excludedLanguages.some((lang) => normalizeLanguage(lang) === normalizeLanguage(job.source))
  )
    throw new Error("DeepL ist für diese Seite oder Sprache nicht mehr aktiviert.");
  const reply = (await chrome.tabs.sendMessage(
    job.tabId,
    { type: "DEEPL_JOB_CHECK", id: job.id },
    { frameId: job.frameId },
  )) as { valid?: boolean };
  if (!reply?.valid) throw new Error("Die ursprüngliche Auswahl ist nicht mehr gültig.");
}
async function finishJob(job: DeepLJob, result: { text?: string; error?: string }): Promise<void> {
  try {
    await chrome.tabs.sendMessage(
      job.tabId,
      { type: "DEEPL_JOB_RESULT", id: job.id, ...result },
      { frameId: job.frameId },
    );
  } catch {
    /* Original page may have closed or navigated. */
  }
}
async function cleanupJobs(): Promise<void> {
  const entries = await chrome.storage.session.get(null);
  const expired = Object.entries(entries)
    .filter(([key, value]) => {
      const job = value as Partial<DeepLJob> | undefined;
      return (
        key.startsWith(JOB_PREFIX) && (!job || typeof job.created !== "number" || Date.now() - job.created > JOB_TTL)
      );
    })
    .map(([key]) => key);
  if (expired.length) await chrome.storage.session.remove(expired);
}
chrome.runtime.onStartup.addListener(() => {
  void cleanupJobs().catch(() => {});
});
chrome.runtime.onInstalled.addListener(() => {
  void cleanupJobs().catch(() => {});
});
async function prepareDeepL(message: Record<string, unknown>, sender: chrome.runtime.MessageSender): Promise<void> {
  const id = typeof message.id === "string" ? message.id : "";
  if (!/^[0-9a-f-]{36}$/i.test(id) || !sender.tab?.id || typeof sender.url !== "string")
    throw new Error("Ungültiger Auftrag.");
  let url: URL;
  try {
    url = new URL(sender.url);
  } catch {
    throw new Error("Ungültige Seite.");
  }
  const text = typeof message.text === "string" ? message.text : "";
  const source = normalizeLanguage(
    typeof message.sourceLanguage === "string" ? message.sourceLanguage : "",
  ).toUpperCase();
  const target = normalizeLanguage(
    typeof message.targetLanguage === "string" ? message.targetLanguage : "",
  ).toUpperCase();
  if (
    !text ||
    text.length > 2400 ||
    !/^[A-Z]{2,3}(?:-[A-Z]{4})?$/.test(source) ||
    !/^[A-Z]{2,3}(?:-[A-Z]{4})?$/.test(target) ||
    source === target
  )
    throw new Error("Ungültiger Übersetzungsauftrag.");
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Ungültige Seite.");
  const job: DeepLJob = {
    id,
    text,
    source,
    target,
    sourceUrl: sender.url,
    tabId: sender.tab.id,
    frameId: sender.frameId ?? 0,
    created: Date.now(),
  };
  await jobStillAllowed(job);
  const stored = await chrome.storage.local.get(["deeplApiKey", "deeplPlan"]);
  const origin = stored.deeplPlan === "pro" ? "https://api.deepl.com/*" : "https://api-free.deepl.com/*";
  if (!stored.deeplApiKey || !(await chrome.permissions.contains({ origins: [origin] })))
    throw new Error("DeepL-Schlüssel oder Berechtigung fehlt. Bitte Einstellungen prüfen.");
  await cleanupJobs();
  const key = JOB_PREFIX + id;
  if ((await chrome.storage.session.get(key))[key]) throw new Error("Auftrag bereits vorhanden.");
  await chrome.storage.session.set({ [key]: job });
  // Best-effort cleanup; access is always rejected after JOB_TTL even if the worker sleeps.
  setTimeout(() => {
    void cleanupJobs();
  }, JOB_TTL + 1000);
  try {
    const confirmation = await chrome.tabs.create({
      url: chrome.runtime.getURL(`src/confirm.html#${id}`),
      active: true,
    });
    if (!confirmation.id) throw new Error("Bestätigungs-Tab konnte nicht geöffnet werden.");
    job.confirmationTab = confirmation.id;
    await chrome.storage.session.set({ [key]: job });
  } catch (error) {
    await chrome.storage.session.remove(key);
    throw error;
  }
}
async function handleConfirmation(
  message: Record<string, unknown>,
  senderTab: number,
): Promise<{ job?: Pick<DeepLJob, "text" | "source" | "target" | "sourceUrl">; ok?: boolean; error?: string }> {
  const id = typeof message.id === "string" ? message.id : "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Ungültiger Auftrag.");
  const key = JOB_PREFIX + id;
  if (busyJobs.has(id)) throw new Error("Auftrag wird bereits verarbeitet.");
  // No second confirmation can race the asynchronous storage access/removal.
  busyJobs.add(id);
  try {
    const job = (await chrome.storage.session.get(key))[key] as DeepLJob | undefined;
    if (!job || Date.now() - job.created > JOB_TTL) {
      await chrome.storage.session.remove(key);
      throw new Error("Auftrag abgelaufen oder bereits verwendet.");
    }
    if (!job.confirmationTab) throw new Error("Bestätigung wird vorbereitet. Bitte erneut versuchen.");
    if (job.confirmationTab !== senderTab) throw new Error("Dieser Tab darf den Auftrag nicht bestätigen.");
    if (message.type === "DEEPL_REVIEW")
      return { job: { text: job.text, source: job.source, target: job.target, sourceUrl: job.sourceUrl } };
    await chrome.storage.session.remove(key); // consume before any network request
    if (message.type === "DEEPL_CANCEL") {
      await finishJob(job, { error: "DeepL-Versand abgebrochen." });
      return { ok: true };
    }
    try {
      await jobStillAllowed(job);
      const stored = await chrome.storage.local.get(["deeplApiKey", "deeplPlan"]);
      const apiKey = typeof stored.deeplApiKey === "string" ? stored.deeplApiKey.trim() : "";
      const host = stored.deeplPlan === "pro" ? "https://api.deepl.com" : "https://api-free.deepl.com";
      if (!apiKey || !(await chrome.permissions.contains({ origins: [`${host}/*`] })))
        throw new Error("DeepL-Schlüssel oder Berechtigung fehlt.");
      const response = await fetch(`${host}/v2/translate`, {
        method: "POST",
        headers: { Authorization: `DeepL-Auth-Key ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          text: [job.text],
          source_lang: job.source,
          target_lang: job.target === "ZH" ? "ZH-HANS" : job.target,
        }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) {
        if (response.status === 403) throw new Error("DeepL hat den API-Schlüssel abgelehnt.");
        if (response.status === 456) throw new Error("DeepL-Kontingent ist aufgebraucht.");
        if (response.status === 429) throw new Error("DeepL-Anfragelimit erreicht. Bitte später erneut versuchen.");
        throw new Error(`DeepL-Anfrage fehlgeschlagen (HTTP ${response.status}).`);
      }
      const data = (await response.json()) as { translations?: Array<{ text?: unknown }> };
      const translated = data.translations?.[0]?.text;
      if (typeof translated !== "string") throw new Error("Ungültige DeepL-Antwort.");
      await finishJob(job, { text: translated });
      return { ok: true };
    } catch (error) {
      const description = error instanceof Error ? error.message : "DeepL-Anfrage fehlgeschlagen.";
      await finishJob(job, { error: description });
      return { error: description };
    }
  } finally {
    busyJobs.delete(id);
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "GET_SETTINGS") {
    void getSettings()
      .then((settings) => sendResponse({ settings, uiLanguage: chrome.i18n.getUILanguage() }))
      .catch(() =>
        sendResponse({
          settings: DEFAULT_SETTINGS,
          uiLanguage: chrome.i18n.getUILanguage(),
          error: "Einstellungen konnten nicht geladen werden.",
        }),
      );
    return true;
  }
  if (message?.type === "PATCH_SETTINGS") {
    if (!(_sender.url || "").startsWith(chrome.runtime.getURL(""))) {
      sendResponse({ error: "Nicht erlaubter Einstellungskontext." });
      return false;
    }
    const patch = message.patch as SettingsPatch | undefined;
    if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
      sendResponse({ error: "Ungültige Einstellungen." });
      return false;
    }
    const expected =
      message.expected && typeof message.expected === "object" && !Array.isArray(message.expected)
        ? (message.expected as Partial<Settings>)
        : {};
    void enqueueUpdate((current) => {
      for (const key of Object.keys(expected) as Array<keyof Settings>) {
        if (JSON.stringify(current[key]) !== JSON.stringify(expected[key]))
          throw new Error("Einstellung wurde anderswo geändert. Bitte neu laden und erneut bearbeiten.");
      }
      return { ...current, ...patch, appearance: { ...current.appearance, ...patch.appearance } };
    })
      .then((settings) => sendResponse({ settings }))
      .catch((error: unknown) =>
        sendResponse({
          error: error instanceof Error ? error.message : "Einstellungen konnten nicht gespeichert werden.",
        }),
      );
    return true;
  }
  if (message?.type === "DEEPL_PREPARE") {
    void prepareDeepL(message, _sender)
      .then(() => sendResponse({ ok: true }))
      .catch((error: unknown) =>
        sendResponse({ error: error instanceof Error ? error.message : "Bestätigung konnte nicht geöffnet werden." }),
      );
    return true;
  }
  if (message?.type === "DEEPL_REVIEW" || message?.type === "DEEPL_CONFIRM" || message?.type === "DEEPL_CANCEL") {
    const senderUrl = (_sender.url || "").split(/[?#]/, 1)[0];
    if (senderUrl !== chrome.runtime.getURL("src/confirm.html") || !_sender.tab?.id) {
      sendResponse({ error: "Nicht erlaubter Bestätigungskontext." });
      return false;
    }
    void handleConfirmation(message, _sender.tab.id)
      .then(sendResponse)
      .catch((error: unknown) =>
        sendResponse({ error: error instanceof Error ? error.message : "DeepL-Anfrage fehlgeschlagen." }),
      );
    return true;
  }
  if (message?.type === "TOGGLE_SITE") {
    if (!(_sender.url || "").startsWith(chrome.runtime.getURL(""))) {
      sendResponse({ error: "Nicht erlaubter Einstellungskontext." });
      return false;
    }
    const hostname = cleanDomain(String(message.hostname || ""));
    if (!hostname) {
      sendResponse({ error: "Für diese Seite ist keine Domainregel möglich." });
      return false;
    }
    void enqueueUpdate((current) => toggleDomain(current, hostname))
      .then((settings) => sendResponse({ settings }))
      .catch(() => sendResponse({ error: "Domainregel konnte nicht gespeichert werden." }));
    return true;
  }
  return false;
});

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== "translate-selection" || !tab?.id) return;
  try {
    await chrome.tabs.sendMessage(tab.id, { type: "SELECTION_SHORTCUT" });
  } catch {
    /* Browser-internal pages do not allow content scripts. */
  }
});

// Remove outstanding sensitive text promptly when its confirmation tab is closed.
chrome.tabs.onRemoved.addListener((tabId) => {
  void (async () => {
    const entries = await chrome.storage.session.get(null);
    for (const [key, value] of Object.entries(entries)) {
      if (!key.startsWith(JOB_PREFIX)) continue;
      const job = value as DeepLJob;
      if (job.confirmationTab === tabId || job.tabId === tabId) {
        await chrome.storage.session.remove(key);
        if (job.confirmationTab === tabId) await finishJob(job, { error: "DeepL-Bestätigung geschlossen." });
      }
    }
  })().catch(() => {});
});
