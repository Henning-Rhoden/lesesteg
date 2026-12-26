import {
  DEFAULT_SETTINGS,
  cleanDomain,
  isDomainAllowed,
  languagesEqual,
  normalizeLanguage,
  normalizeSettings,
  toggleDomain,
  SETTINGS_KEY,
  type Settings,
  type SettingsPatch,
} from "./shared/settings";
import { errorPayload, UiError, type ErrorPayload } from "./shared/errors";
import {
  messageType,
  type DeeplJobInfo,
  type DeeplPrepareRequest,
  type DeeplReviewRequest,
  type DeeplConfirmRequest,
  type DeeplCancelRequest,
  type GetSettingsResponse,
  type PatchSettingsRequest,
  type PatchSettingsResponse,
} from "./shared/protocol";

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

chrome.runtime.onInstalled.addListener((details) => {
  void enqueueUpdate((current) => current).catch((error) =>
    console.error("Lesesteg settings initialization failed", error),
  );
  if (details.reason !== "install") return;
  void chrome.tabs.create({ url: chrome.runtime.getURL("options/welcome.html") }).catch(() => {
    /* Welcome page is optional; the extension works without it. */
  });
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
    settings.excludedLanguages.some((lang) => languagesEqual(lang, job.source))
  )
    throw new UiError("errorDeeplInactive");
  const reply = (await chrome.tabs.sendMessage(
    job.tabId,
    { type: "DEEPL_JOB_CHECK", id: job.id },
    { frameId: job.frameId },
  )) as { valid?: boolean };
  if (!reply?.valid) throw new UiError("errorSelectionInvalid");
}
async function finishJob(job: DeepLJob, result: { text?: string } & ErrorPayload): Promise<void> {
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
async function prepareDeepL(
  message: Partial<DeeplPrepareRequest>,
  sender: chrome.runtime.MessageSender,
): Promise<void> {
  const id = typeof message.id === "string" ? message.id : "";
  if (!/^[0-9a-f-]{36}$/i.test(id) || !sender.tab?.id || typeof sender.url !== "string")
    throw new UiError("errorInvalidJob");
  let url: URL;
  try {
    url = new URL(sender.url);
  } catch {
    throw new UiError("errorInvalidPage");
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
    throw new UiError("errorInvalidTranslationJob");
  if (!["http:", "https:"].includes(url.protocol)) throw new UiError("errorInvalidPage");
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
    throw new UiError("errorDeeplKeyMissing");
  await cleanupJobs();
  const key = JOB_PREFIX + id;
  if ((await chrome.storage.session.get(key))[key]) throw new UiError("errorJobExists");
  await chrome.storage.session.set({ [key]: job });
  // Best-effort cleanup; access is always rejected after JOB_TTL even if the worker sleeps.
  setTimeout(() => {
    void cleanupJobs();
  }, JOB_TTL + 1000);
  try {
    const confirmation = await chrome.tabs.create({
      url: chrome.runtime.getURL(`options/confirm.html#${id}`),
      active: true,
    });
    if (!confirmation.id) throw new UiError("errorConfirmUnavailable");
    job.confirmationTab = confirmation.id;
    await chrome.storage.session.set({ [key]: job });
  } catch (error) {
    await chrome.storage.session.remove(key);
    throw error;
  }
}
async function handleConfirmation(
  message: DeeplReviewRequest | DeeplConfirmRequest | DeeplCancelRequest,
  senderTab: number,
): Promise<{ job?: DeeplJobInfo; ok?: boolean } & ErrorPayload> {
  const id = typeof message.id === "string" ? message.id : "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new UiError("errorInvalidJob");
  const key = JOB_PREFIX + id;
  if (busyJobs.has(id)) throw new UiError("errorJobAlreadyRunning");
  // No second confirmation can race the asynchronous storage access/removal.
  busyJobs.add(id);
  try {
    const job = (await chrome.storage.session.get(key))[key] as DeepLJob | undefined;
    if (!job || Date.now() - job.created > JOB_TTL) {
      await chrome.storage.session.remove(key);
      throw new UiError("errorJobExpired");
    }
    if (!job.confirmationTab) throw new UiError("errorJobPending");
    if (job.confirmationTab !== senderTab) throw new UiError("errorJobWrongTab");
    if (message.type === "DEEPL_REVIEW")
      return { job: { text: job.text, source: job.source, target: job.target, sourceUrl: job.sourceUrl } };
    await chrome.storage.session.remove(key); // consume before any network request
    if (message.type === "DEEPL_CANCEL") {
      await finishJob(job, { errorCode: "deeplCancelled" });
      return { ok: true };
    }
    try {
      await jobStillAllowed(job);
      const stored = await chrome.storage.local.get(["deeplApiKey", "deeplPlan"]);
      const apiKey = typeof stored.deeplApiKey === "string" ? stored.deeplApiKey.trim() : "";
      const host = stored.deeplPlan === "pro" ? "https://api.deepl.com" : "https://api-free.deepl.com";
      if (!apiKey || !(await chrome.permissions.contains({ origins: [`${host}/*`] })))
        throw new UiError("errorDeeplKeyMissing");
      const response = await fetch(`${host}/v2/translate`, {
        method: "POST",
        headers: { Authorization: `DeepL-Auth-Key ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          text: [job.text],
          source_lang: job.source.startsWith("ZH") ? "ZH" : job.source,
          target_lang: job.target === "ZH" ? "ZH-HANS" : job.target,
        }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) {
        if (response.status === 403) throw new UiError("errorDeeplKeyRejected");
        if (response.status === 456) throw new UiError("errorDeeplQuota");
        if (response.status === 429) throw new UiError("errorDeeplRateLimit");
        throw new UiError("errorDeeplHttp", { status: response.status });
      }
      const data = (await response.json()) as { translations?: Array<{ text?: unknown }> };
      const translated = data.translations?.[0]?.text;
      if (typeof translated !== "string") throw new UiError("errorDeeplInvalidResponse");
      await finishJob(job, { text: translated });
      return { ok: true };
    } catch (error) {
      const payload = errorPayload(error, "errorDeeplRequest");
      await finishJob(job, payload);
      return payload;
    }
  } finally {
    busyJobs.delete(id);
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const type = messageType(message);
  if (type === "GET_SETTINGS") {
    void getSettings()
      .then((settings) =>
        sendResponse({ settings, uiLanguage: chrome.i18n.getUILanguage() } satisfies GetSettingsResponse),
      )
      .catch(() =>
        sendResponse({
          settings: DEFAULT_SETTINGS,
          uiLanguage: chrome.i18n.getUILanguage(),
          ...errorPayload(new UiError("errorSettingsLoad")),
        } satisfies GetSettingsResponse),
      );
    return true;
  }
  if (type === "PATCH_SETTINGS") {
    if (!(_sender.url || "").startsWith(chrome.runtime.getURL(""))) {
      sendResponse(errorPayload(new UiError("errorSettingsContext")));
      return false;
    }
    const request = message as PatchSettingsRequest;
    const patch = request.patch as SettingsPatch | undefined;
    if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
      sendResponse(errorPayload(new UiError("errorSettingsInvalid")));
      return false;
    }
    const expected =
      request.expected && typeof request.expected === "object" && !Array.isArray(request.expected)
        ? request.expected
        : {};
    void enqueueUpdate((current) => {
      for (const key of Object.keys(expected) as Array<keyof Settings>) {
        if (JSON.stringify(current[key]) !== JSON.stringify(expected[key])) throw new UiError("errorSettingsChanged");
      }
      return { ...current, ...patch, appearance: { ...current.appearance, ...patch.appearance } };
    })
      .then((settings) => sendResponse({ settings } satisfies PatchSettingsResponse))
      .catch((error: unknown) => sendResponse(errorPayload(error, "errorSettingsSave")));
    return true;
  }
  if (type === "DEEPL_PREPARE") {
    void prepareDeepL(message as Partial<DeeplPrepareRequest>, _sender)
      .then(() => sendResponse({ ok: true }))
      .catch((error: unknown) => sendResponse(errorPayload(error, "errorConfirmUnavailable")));
    return true;
  }
  if (type === "DEEPL_REVIEW" || type === "DEEPL_CONFIRM" || type === "DEEPL_CANCEL") {
    const senderUrl = (_sender.url || "").split(/[?#]/, 1)[0];
    if (senderUrl !== chrome.runtime.getURL("options/confirm.html") || !_sender.tab?.id) {
      sendResponse(errorPayload(new UiError("errorConfirmationContext")));
      return false;
    }
    void handleConfirmation(message as DeeplReviewRequest | DeeplConfirmRequest | DeeplCancelRequest, _sender.tab.id)
      .then(sendResponse)
      .catch((error: unknown) => sendResponse(errorPayload(error, "errorDeeplRequest")));
    return true;
  }
  if (type === "TOGGLE_SITE") {
    if (!(_sender.url || "").startsWith(chrome.runtime.getURL(""))) {
      sendResponse(errorPayload(new UiError("errorSettingsContext")));
      return false;
    }
    const hostname = cleanDomain(String((message as { hostname?: unknown }).hostname || ""));
    if (!hostname) {
      sendResponse(errorPayload(new UiError("errorDomainRuleUnavailable")));
      return false;
    }
    void enqueueUpdate((current) => toggleDomain(current, hostname))
      .then((settings) => sendResponse({ settings }))
      .catch(() => sendResponse(errorPayload(new UiError("errorDomainRuleSave"))));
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
        if (job.confirmationTab === tabId) await finishJob(job, { errorCode: "deeplConfirmationClosed" });
      }
    }
  })().catch(() => {});
});
