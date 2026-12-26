import {
  DEFAULT_SETTINGS,
  isDomainAllowed,
  languagesEqual,
  normalizeLanguage,
  normalizeSettings,
  SETTINGS_KEY,
} from "./shared/settings";
import { TimeoutError, withTimeout } from "./shared/async";
import { localizeError, type ErrorPayload } from "./shared/errors";
import { localizeElement, resolveInterfaceLanguage, t, type Locale } from "./shared/i18n";
import { fillLanguageSelect, languageName } from "./shared/languages";
import {
  messageType,
  type DeeplJobCheckRequest,
  type DeeplJobResultMessage,
  type DeeplPrepareRequest,
  type GetHostResponse,
  type GetSettingsRequest,
  type GetSettingsResponse,
} from "./shared/protocol";
import { backdropColor, readableTranslationColor } from "./content/color";
import { cleanForAnalysis, estimatedLanguage, type Detection } from "./content/detection";
import { createOverlay, createTranslationShadow } from "./content/overlay";

interface LanguageResult {
  detectedLanguage: string;
  confidence: number;
}

interface DownloadMonitor {
  addEventListener(type: "downloadprogress", listener: (event: { loaded: number }) => void): void;
}

interface DetectorInstance {
  detect(text: string, options?: { signal?: AbortSignal }): Promise<LanguageResult[]>;
}

interface DetectorAPI {
  availability(): Promise<string>;
  create(options?: { signal?: AbortSignal; monitor?: (monitor: DownloadMonitor) => void }): Promise<DetectorInstance>;
}

interface TranslationPair {
  sourceLanguage: string;
  targetLanguage: string;
}

interface TranslatorInstance {
  translate(text: string, options?: { signal?: AbortSignal }): Promise<string>;
}

interface TranslatorAPI {
  availability(pair: TranslationPair): Promise<string>;
  create(
    pair: TranslationPair & { signal?: AbortSignal; monitor?: (monitor: DownloadMonitor) => void },
  ): Promise<TranslatorInstance>;
}

const CANDIDATE_SELECTOR = [
  "p",
  "li",
  "blockquote",
  "h1",
  "h2",
  "h3",
  "h4",
  "[role='paragraph']",
  "[data-testid='tweetText']",
  "div[lang]",
].join(",");

const SKIP_SELECTOR = [
  "pre",
  "code",
  "input",
  "textarea",
  "select",
  "button",
  "[contenteditable]:not([contenteditable='false' i])",
  "[role='textbox']",
  "script",
  "style",
  "noscript",
  "svg",
  "[data-lesesteg-ui]",
  "#lesesteg-overlay",
].join(",");

const detectorApi = (globalThis as typeof globalThis & { LanguageDetector?: DetectorAPI }).LanguageDetector;
const translatorApi = (globalThis as typeof globalThis & { Translator?: TranslatorAPI }).Translator;

const detectedTextCache = new Map<string, Detection | null>();
const translatedTextCache = new Map<string, { text: string; engine: "Browser" | "DeepL" }>();
const translatorInstances = new Map<string, Promise<TranslatorInstance>>();
const pairAvailability = new Map<string, { status: string; checkedAt: number }>();
const translatorControllers = new Map<string, AbortController>();
const operationControllers = new Set<AbortController>();
const MODEL_TIMEOUT_MS = 120_000;
const AVAILABILITY_TIMEOUT_MS = 8_000;
const DETECTION_TIMEOUT_MS = 8_000;
const AVAILABILITY_RETRY_MS = 15_000;
const pairAvailabilityPending = new Map<string, Promise<string>>();
const outputRegistry = new Map<HTMLElement, HTMLElement>();
const originalDisplay = new WeakMap<HTMLElement, { value: string; priority: string }>();

let settings = DEFAULT_SETTINGS;
let initialized = false;
let uiLanguage = navigator.language || "de";
let interfaceLanguage: Locale = "en";
let detectorPromise: Promise<DetectorInstance> | undefined;
let detectorController: AbortController | undefined;
let activeTarget: HTMLElement | undefined;
let activeDetection: Detection | undefined;
let activeSelection: string | undefined;
let isSelectionMode = false;
let hoverTimer = 0;
let hideTimer = 0;
let noticeTimer = 0;
let selectionCardTimer = 0;
let isObserving = false;
let interactionVersion = 0;
let cloudOffer: { version: number; text: string } | undefined;
let pendingCloud:
  { id: string; valid: () => boolean; complete: (text?: string, error?: string) => void; timer: number } | undefined;
let lastDetectorAvailability: string | undefined;
let observationVersion = 0;

// The exact input is part of the identity: URLs, case and later characters matter.
function cacheKey(text: string): string {
  return text;
}

function remember<K, V>(cache: Map<K, V>, key: K, value: V, max: number): void {
  cache.delete(key);
  cache.set(key, value);
  while (cache.size > max) cache.delete(cache.keys().next().value!);
}

function effectiveTranslationColor(anchor?: Element | null): string {
  const preferred = settings.appearance.color;
  const element = anchor?.isConnected ? anchor : (document.body ?? document.documentElement);
  return readableTranslationColor(preferred, backdropColor(element));
}

function isActive(): boolean {
  return initialized && settings.enabled && isDomainAllowed(settings, location.hostname);
}

function getTargetLanguage(): string {
  return settings.targetMode === "system"
    ? normalizeLanguage(uiLanguage || navigator.language)
    : normalizeLanguage(settings.targetLanguage);
}

function isLanguageIgnored(language: string): boolean {
  return (
    languagesEqual(language, getTargetLanguage()) ||
    settings.excludedLanguages.some((excluded) => languagesEqual(excluded, language))
  );
}

function pairKey(sourceLanguage: string, targetLanguage: string): string {
  return `${normalizeLanguage(sourceLanguage)}>${normalizeLanguage(targetLanguage)}`;
}

function primeTranslatorPair(sourceLanguage: string, targetLanguage: string): void {
  if (!translatorApi) return;
  const pair = {
    sourceLanguage: normalizeLanguage(sourceLanguage),
    targetLanguage: normalizeLanguage(targetLanguage),
  };
  const key = pairKey(pair.sourceLanguage, pair.targetLanguage);
  const cached = pairAvailability.get(key);
  if (
    (cached && (cached.status !== "unavailable" || Date.now() - cached.checkedAt < AVAILABILITY_RETRY_MS)) ||
    pairAvailabilityPending.has(key)
  )
    return;

  const version = observationVersion;
  const pending = withTimeout(translatorApi.availability(pair), AVAILABILITY_TIMEOUT_MS)
    .then((status) => {
      if (isActive() && version === observationVersion) pairAvailability.set(key, { status, checkedAt: Date.now() });
      return status;
    })
    .catch(() => {
      if (isActive() && version === observationVersion)
        pairAvailability.set(key, { status: "unavailable", checkedAt: Date.now() });
      return "unavailable";
    })
    .finally(() => pairAvailabilityPending.delete(key));

  pairAvailabilityPending.set(key, pending);
}

async function getDetectorAvailability(): Promise<string> {
  if (!detectorApi) return "unavailable";
  try {
    const status = await withTimeout(detectorApi.availability(), AVAILABILITY_TIMEOUT_MS);
    if (lastDetectorAvailability !== undefined && status !== lastDetectorAvailability) detectedTextCache.clear();
    lastDetectorAvailability = status;
    return status;
  } catch {
    return "unavailable";
  }
}

async function getDetector(): Promise<DetectorInstance> {
  if (!detectorApi) throw new Error("Language Detector API unavailable");
  if (!detectorPromise) {
    const controller = new AbortController();
    detectorController = controller;
    detectorPromise = withTimeout(detectorApi.create({ signal: controller.signal }), MODEL_TIMEOUT_MS, () =>
      controller.abort(),
    ).catch((error: unknown) => {
      if (detectorController === controller) {
        detectorPromise = undefined;
        detectorController = undefined;
      }
      throw error;
    });
  }
  return detectorPromise;
}

async function detectText(text: string): Promise<Detection | null> {
  if (!isActive()) return null;
  const version = observationVersion;
  const clean = cleanForAnalysis(text);
  if (clean.length < 20 || [...clean.matchAll(/\p{L}/gu)].length < 16) return null;
  const key = cacheKey(clean);
  const available = await getDetectorAvailability();
  if (detectedTextCache.has(key)) return detectedTextCache.get(key) ?? null;

  let result: Detection | null = null;
  if (!isActive() || version !== observationVersion) return null;
  if (detectorApi && (available === "available" || detectorPromise)) {
    try {
      const detector = await getDetector();
      const operation = new AbortController();
      operationControllers.add(operation);
      let results: LanguageResult[];
      try {
        results = await withTimeout(detector.detect(clean, { signal: operation.signal }), DETECTION_TIMEOUT_MS, () =>
          operation.abort(),
        );
      } finally {
        operationControllers.delete(operation);
      }
      const [top] = results;
      if (top?.detectedLanguage && top.detectedLanguage !== "und") {
        result = { language: normalizeLanguage(top.detectedLanguage), confidence: top.confidence, method: "model" };
      }
    } catch {
      /* Fall back to the explicitly labelled heuristic. */
    }
  }
  if (!isActive() || version !== observationVersion) return null;
  if (!result) result = estimatedLanguage(clean);
  if (!result || result.confidence < settings.confidenceThreshold) result = null;
  remember(detectedTextCache, key, result, 300);
  if (result && !isLanguageIgnored(result.language)) primeTranslatorPair(result.language, getTargetLanguage());
  return result;
}

function isCandidateEligible(element: HTMLElement): boolean {
  if (!element.isConnected || element.closest(SKIP_SELECTOR)) return false;
  if (element.isContentEditable || element.hasAttribute("hidden")) return false;
  if (element.getAttribute("aria-hidden") === "true") return false;
  if (element.closest("[data-lesesteg-output]") || element.querySelector(SKIP_SELECTOR)) return false;

  const text = element.innerText?.trim() ?? "";
  if (text.length < 24 || text.length > 2400) return false;
  const clean = cleanForAnalysis(text);
  const letters = [...clean.matchAll(/\p{L}/gu)].length;
  return clean.length >= 20 && letters >= 16;
}

const {
  host,
  shadow,
  badge,
  sourceLanguageText,
  targetLanguageText,
  badgeAction,
  selectionCard,
  selectionOriginal,
  selectionStatus,
  selectionResult,
  selectionAction,
  prepareDetector,
  selectionSource,
  notice,
} = createOverlay();
let languageOptionsReady = false;

function refreshInterface(): void {
  interfaceLanguage = resolveInterfaceLanguage(settings.interfaceLanguage, uiLanguage);
  localizeElement(interfaceLanguage, shadow);
  if (languageOptionsReady) {
    fillLanguageSelect(selectionSource, interfaceLanguage, {
      includeAuto: true,
      selected: selectionSource.value || "auto",
    });
  } else {
    fillLanguageSelect(selectionSource, interfaceLanguage, { includeAuto: true });
    languageOptionsReady = true;
  }
}
refreshInterface();

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function placeBadge(rect: DOMRect): void {
  const width = Math.min(244, window.innerWidth - 20);
  const left = clamp(rect.right - width, 10, window.innerWidth - width - 10);
  const preferredTop = rect.top - 47;
  const top = preferredTop > 8 ? preferredTop : rect.bottom + 8;
  badge.style.left = `${left}px`;
  badge.style.top = `${clamp(top, 8, window.innerHeight - 49)}px`;
}

function showBadge(rect: DOMRect, detection: Detection, selection = false): void {
  if (!settings.enabled || !isDomainAllowed(settings, location.hostname)) return;
  if (isLanguageIgnored(detection.language)) return;
  const target = getTargetLanguage();
  sourceLanguageText.textContent = normalizeLanguage(detection.language).toUpperCase();
  targetLanguageText.textContent = target.toUpperCase();
  badgeAction.textContent = t(interfaceLanguage, selection ? "badgeTranslateSelection" : "badgeTranslate");
  badge.dataset.loading = "false";
  badge.disabled = false;
  badge.dataset.visible = "true";
  badge.hidden = false;
  selectionCard.hidden = true;
  placeBadge(rect);
  activeDetection = detection;
  isSelectionMode = selection;
}

function hideBadge(): void {
  badge.dataset.visible = "false";
  activeTarget = undefined;
  activeDetection = undefined;
  activeSelection = undefined;
  isSelectionMode = false;
  const version = interactionVersion;
  window.setTimeout(() => {
    if (version === interactionVersion && badge.dataset.visible !== "true") badge.hidden = true;
  }, 180);
}

function scheduleHide(): void {
  window.clearTimeout(hideTimer);
  hideTimer = window.setTimeout(() => {
    if (!selectionCard.hidden) return;
    if (!badge.matches(":hover")) hideBadge();
  }, 180);
}

function showNotice(message: string, rect?: DOMRect): void {
  notice.textContent = message;
  notice.hidden = false;
  const width = Math.min(330, Math.max(0, window.innerWidth - 20));
  const maxLeft = Math.max(10, window.innerWidth - width - 10);
  const left = rect ? clamp(rect.left, 10, maxLeft) : maxLeft;
  const top = rect ? clamp(rect.bottom + 10, 10, Math.max(10, window.innerHeight - 60)) : 18;
  notice.style.left = `${left}px`;
  notice.style.top = `${top}px`;
  window.clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => {
    notice.hidden = true;
  }, 3600);
}

function candidateFromTarget(target: EventTarget | null): HTMLElement | undefined {
  const element = target instanceof Element ? target : target instanceof Node ? target.parentElement : null;
  const candidate = element?.closest<HTMLElement>(CANDIDATE_SELECTOR);
  return candidate && isCandidateEligible(candidate) ? candidate : undefined;
}

async function handleHover(element: HTMLElement): Promise<void> {
  if (!settings.enabled || !isDomainAllowed(settings, location.hostname)) return;
  const text = element.innerText.trim();
  const detection = await detectText(text);
  if (!detection || isLanguageIgnored(detection.language) || activeTarget !== element) return;
  activeDetection = detection;
  showBadge(element.getBoundingClientRect(), detection);
}

let selectionReturnFocus: HTMLElement | undefined;
function openSelection(text: string, rect: DOMRect, keyboard = false, keepVisible = false): void {
  if (!isActive()) return;
  const version = ++interactionVersion;
  if (keyboard && selectionCard.hidden)
    selectionReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
  else if (selectionCard.hidden) selectionReturnFocus = undefined;
  activeTarget = undefined;
  activeDetection = undefined;
  activeSelection = text.slice(0, 2400);
  const selectedText = activeSelection;
  isSelectionMode = true;
  selectionOriginal.textContent = selectedText;
  selectionSource.value = "auto";
  cloudOffer = undefined;
  selectionStatus.textContent = t(interfaceLanguage, "selectionDetecting");
  selectionResult.hidden = true;
  selectionResult.textContent = "";
  selectionAction.textContent = t(interfaceLanguage, "selectionTranslateInto", {
    language: languageName(getTargetLanguage(), interfaceLanguage),
  });
  selectionAction.disabled = true;
  selectionAction.hidden = false;
  prepareDetector.hidden = true;
  selectionCard.hidden = !keepVisible;
  badge.hidden = true;
  window.clearTimeout(selectionCardTimer);

  const showCard = (): void => {
    if (version !== interactionVersion || !isActive() || activeSelection !== selectedText) return;
    window.clearTimeout(selectionCardTimer);
    const width = Math.min(330, window.innerWidth - 20);
    selectionCard.style.left = `${clamp(rect.left, 10, window.innerWidth - width - 10)}px`;
    selectionCard.style.top = `${clamp(rect.bottom + 12, 10, Math.max(10, window.innerHeight - 320))}px`;
    selectionCard.hidden = false;
    constrainSelectionCard();
    if (keyboard) selectionSource.focus();
    void getDetectorAvailability().then((status) => {
      if (version !== interactionVersion || !isActive() || selectionCard.hidden) return;
      prepareDetector.hidden =
        !detectorApi || Boolean(detectorPromise) || (status !== "downloadable" && status !== "downloading");
    });
  };

  if (keepVisible) showCard();
  else selectionCardTimer = window.setTimeout(showCard, 250);

  void detectText(selectedText).then((detection) => {
    if (version !== interactionVersion || !isActive() || activeSelection !== selectedText) return;
    if (detection && isLanguageIgnored(detection.language)) {
      activeDetection = undefined;
      if (!keepVisible) {
        selectionCard.hidden = true;
        activeSelection = undefined;
        isSelectionMode = false;
        const restore = selectionReturnFocus;
        selectionReturnFocus = undefined;
        if (keyboard && restore?.isConnected && restore !== document.body) restore.focus({ preventScroll: true });
        return;
      }
      selectionStatus.textContent =
        normalizeLanguage(detection.language) === getTargetLanguage()
          ? t(interfaceLanguage, "selectionSameLanguage")
          : t(interfaceLanguage, "selectionExcluded");
      selectionAction.disabled = true;
      selectionAction.hidden = true;
      return;
    }
    if (!detection) {
      selectionStatus.textContent = t(interfaceLanguage, "selectionNotDetected");
      selectionAction.disabled = true;
      selectionAction.hidden = true;
      if (selectionCard.hidden) showCard();
      return;
    }
    activeDetection = detection;
    primeTranslatorPair(detection.language, getTargetLanguage());
    selectionStatus.textContent =
      detection.method === "model"
        ? t(interfaceLanguage, "selectionDetectedModel", {
            language: languageName(detection.language, interfaceLanguage),
            percent: Math.round(detection.confidence * 100),
          })
        : t(interfaceLanguage, "selectionDetectedHeuristic", {
            language: languageName(detection.language, interfaceLanguage),
          });
    selectionAction.disabled = false;
    selectionAction.hidden = false;
    if (selectionCard.hidden) showCard();
  });
}

selectionSource.addEventListener("change", () => {
  if (!activeSelection || !isActive()) return;
  cloudOffer = undefined;
  const chosen = selectionSource.value;
  if (chosen === "auto") {
    openSelection(activeSelection, selectionCard.getBoundingClientRect(), false, true);
    return;
  }
  interactionVersion += 1;
  selectionResult.hidden = true;
  if (isLanguageIgnored(chosen)) {
    activeDetection = undefined;
    selectionStatus.textContent =
      normalizeLanguage(chosen) === getTargetLanguage()
        ? t(interfaceLanguage, "selectionSameLanguage")
        : t(interfaceLanguage, "selectionExcluded");
    selectionAction.disabled = true;
    selectionAction.hidden = true;
    return;
  }
  activeDetection = { language: chosen, confidence: 1, method: "manual" };
  selectionStatus.textContent = t(interfaceLanguage, "selectionManual", {
    language: languageName(chosen, interfaceLanguage),
  });
  selectionAction.textContent = t(interfaceLanguage, "selectionTranslateInto", {
    language: languageName(getTargetLanguage(), interfaceLanguage),
  });
  selectionAction.disabled = false;
  selectionAction.hidden = false;
  primeTranslatorPair(chosen, getTargetLanguage());
});

prepareDetector.addEventListener("click", () => {
  if (!detectorApi || !isActive() || !activeSelection) return;
  const version = interactionVersion;
  const text = activeSelection;
  prepareDetector.disabled = true;
  selectionStatus.textContent = t(interfaceLanguage, "selectionModelPreparing");
  // create() is called synchronously from the click, preserving user activation.
  try {
    const controller = new AbortController();
    detectorController = controller;
    detectorPromise = withTimeout(
      detectorApi.create({
        signal: controller.signal,
        monitor(monitor) {
          monitor.addEventListener("downloadprogress", (event) => {
            if (version === interactionVersion && isActive())
              selectionStatus.textContent = t(interfaceLanguage, "selectionModelProgress", {
                percent: Math.round(event.loaded * 100),
              });
          });
        },
      }),
      MODEL_TIMEOUT_MS,
      () => controller.abort(),
    );
    void detectorPromise
      .then(() => {
        detectedTextCache.clear();
        if (version === interactionVersion && isActive() && activeSelection === text && !selectionCard.hidden) {
          openSelection(text, selectionCard.getBoundingClientRect(), false, true);
        }
      })
      .catch(() => {
        if (detectorController === controller) {
          detectorPromise = undefined;
          detectorController = undefined;
        }
        if (version === interactionVersion && isActive())
          selectionStatus.textContent = t(interfaceLanguage, "selectionModelUnavailable");
      })
      .finally(() => {
        prepareDetector.disabled = false;
      });
  } catch {
    detectorPromise = undefined;
    prepareDetector.disabled = false;
    selectionStatus.textContent = t(interfaceLanguage, "selectionModelStartFailed");
  }
});

function restoreOutput(target: HTMLElement): void {
  const previous = originalDisplay.get(target);
  if (previous) {
    if (previous.value) target.style.setProperty("display", previous.value, previous.priority);
    else target.style.removeProperty("display");
  }
  outputRegistry.get(target)?.remove();
  outputRegistry.delete(target);
  originalDisplay.delete(target);
  if (outputRegistry.size === 0) pauseObserver();
}

function clearOutputs(): void {
  for (const target of [...outputRegistry.keys()]) restoreOutput(target);
}

function showTranslationOutput(
  target: HTMLElement,
  translated: string,
  sourceLanguage: string,
  targetLanguage: string,
  engine: "Browser" | "DeepL",
): void {
  let output = outputRegistry.get(target);
  if (!output) {
    output = document.createElement("div");
    output.dataset.lesestegOutput = "true";
    output.style.setProperty("display", "block", "important");
    output.style.setProperty("position", "relative", "important");
    output.style.setProperty("z-index", "1", "important");
    output.style.setProperty("margin", "10px 0 0", "important");
    output.style.setProperty("font", "inherit", "important");
    output.style.setProperty("line-height", "inherit", "important");

    const outputShadow = output.attachShadow({ mode: "open" });
    const { translation, label, text, restore } = createTranslationShadow(outputShadow);
    restore.textContent = t(interfaceLanguage, "outputRestore");
    translation.style.setProperty("--translation-color", effectiveTranslationColor(target.parentElement ?? target));
    translation.dataset.italic = String(settings.appearance.italic);
    translation.dataset.divider = String(settings.appearance.divider);
    translation.dataset.frame = String(settings.appearance.frame);
    restore.addEventListener("click", () => {
      // Invalidate a pending hide from the completed translation before re-hover.
      interactionVersion += 1;
      window.clearTimeout(hoverTimer);
      hideBadge();
      restoreOutput(target);
    });

    outputShadow.host.addEventListener("click", (event) => event.stopPropagation());
    (output as HTMLElement & { updateText?: (value: string, labelText: string) => void }).updateText = (
      value,
      labelText,
    ) => {
      text.textContent = value;
      label.textContent = labelText;
    };
    outputRegistry.set(target, output);
    target.insertAdjacentElement("afterend", output);
    startObserving();
  }

  const outputWithUpdater = output as HTMLElement & { updateText?: (value: string, labelText: string) => void };
  output.lang = targetLanguage;
  outputWithUpdater.updateText?.(
    translated,
    t(interfaceLanguage, "outputLabel", {
      engine,
      source: sourceLanguage.toUpperCase(),
      target: targetLanguage.toUpperCase(),
    }),
  );

  if (settings.translationMode === "replace" && !originalDisplay.has(target)) {
    originalDisplay.set(target, {
      value: target.style.getPropertyValue("display"),
      priority: target.style.getPropertyPriority("display"),
    });
    target.style.setProperty("display", "none", "important");
  }
}

function constrainSelectionCard(): void {
  if (selectionCard.hidden) return;
  const rect = selectionCard.getBoundingClientRect();
  if (rect.bottom > window.innerHeight - 10)
    selectionCard.style.top = `${Math.max(10, window.innerHeight - rect.height - 10)}px`;
}
window.addEventListener("resize", constrainSelectionCard);

function showSelectionResult(
  translated: string,
  sourceLanguage: string,
  targetLanguage: string,
  engine: "Browser" | "DeepL",
): void {
  selectionStatus.textContent = `${sourceLanguage.toUpperCase()} → ${targetLanguage.toUpperCase()} · ${engine}`;
  selectionResult.textContent = translated;
  selectionResult.lang = targetLanguage;
  const resultColor = effectiveTranslationColor(selectionCard);
  selectionResult.style.color = resultColor;
  selectionResult.style.fontStyle = settings.appearance.italic ? "italic" : "normal";
  selectionResult.style.border = settings.appearance.frame ? `1px solid ${resultColor}88` : "0";
  if (!settings.appearance.frame && settings.appearance.divider)
    selectionResult.style.borderTop = `1px solid ${resultColor}55`;
  selectionResult.style.padding = settings.appearance.frame ? "10px" : "10px 0 0";
  selectionResult.hidden = false;
  constrainSelectionCard();
  selectionAction.textContent = t(interfaceLanguage, "selectionRetryTranslate");
  selectionAction.disabled = false;
}

async function translateCurrent(): Promise<void> {
  const detection = activeDetection;
  const targetLanguage = getTargetLanguage();
  const selectionMode = isSelectionMode;
  const version = interactionVersion;
  const text = selectionMode ? activeSelection : activeTarget?.innerText.trim();
  const target = activeTarget;
  if (!text || !detection || !isActive() || isLanguageIgnored(detection.language)) return;
  const valid = () =>
    isActive() &&
    version === interactionVersion &&
    getTargetLanguage() === targetLanguage &&
    (selectionMode
      ? activeSelection === text && !selectionCard.hidden
      : Boolean(target?.isConnected && target.innerText.trim() === text));

  const sourceLanguage = normalizeLanguage(detection.language);
  const key = `${pairKey(sourceLanguage, targetLanguage)}:${cacheKey(text)}`;
  const rect = selectionMode ? selectionCard.getBoundingClientRect() : target?.getBoundingClientRect();

  const setProgress = (message: string): void => {
    if (!valid()) return;
    if (selectionMode) {
      selectionStatus.textContent = message;
      selectionAction.disabled = true;
    } else {
      badge.dataset.loading = "true";
      badgeAction.textContent = message;
      badge.disabled = true;
    }
  };

  const setFailure = (message: string): void => {
    if (!valid()) return;
    if (selectionMode) {
      selectionStatus.textContent = message;
      selectionAction.textContent = t(interfaceLanguage, "selectionTranslateInto", {
        language: languageName(getTargetLanguage(), interfaceLanguage),
      });
      selectionAction.disabled = false;
    } else {
      badge.dataset.loading = "false";
      badgeAction.textContent = t(interfaceLanguage, "badgeUnavailable");
      badge.disabled = false;
      showNotice(message, rect);
    }
  };

  const offerCloud = (localError: string): void => {
    if (!valid()) return;
    if (!settings.cloudFallback) {
      setFailure(localError);
      return;
    }
    cloudOffer = { version, text };
    const warning = t(interfaceLanguage, "noticeLocalUnavailable");
    if (selectionMode) {
      selectionStatus.textContent = warning;
      selectionAction.textContent = t(interfaceLanguage, "selectionDeeplOpen");
      selectionAction.disabled = false;
    } else {
      badge.dataset.loading = "false";
      badge.disabled = false;
      badgeAction.textContent = t(interfaceLanguage, "badgeDeeplConfirm");
      showNotice(warning, rect);
    }
  };
  if (cloudOffer?.version === version && cloudOffer.text === text) {
    cloudOffer = undefined;
    setProgress(t(interfaceLanguage, "progressOpeningConfirmation"));
    // getRandomValues is available even on non-local HTTP pages, unlike randomUUID.
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    const id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    if (pendingCloud) window.clearTimeout(pendingCloud.timer);
    const complete = (result?: string, error?: string) => {
      if (!valid()) return;
      if (error || typeof result !== "string") {
        setFailure(error || t(interfaceLanguage, "errorDeeplInvalidResponse"));
        return;
      }
      remember(translatedTextCache, key, { text: result, engine: "DeepL" }, 200);
      if (selectionMode) showSelectionResult(result, sourceLanguage, targetLanguage, "DeepL");
      else if (target) {
        showTranslationOutput(target, result, sourceLanguage, targetLanguage, "DeepL");
        hideBadge();
      }
    };
    const timer = window.setTimeout(() => {
      if (pendingCloud?.id === id) {
        pendingCloud = undefined;
        complete(undefined, t(interfaceLanguage, "deeplConfirmationExpired"));
      }
    }, 150_000);
    pendingCloud = { id, valid, complete, timer };
    try {
      const request: DeeplPrepareRequest = {
        type: "DEEPL_PREPARE",
        id,
        text,
        sourceLanguage,
        targetLanguage,
      };
      const response = (await chrome.runtime.sendMessage(request)) as ErrorPayload;
      if (response?.error || response?.errorCode) throw new Error(localizeError(interfaceLanguage, response));
      if (valid()) {
        if (selectionMode) selectionStatus.textContent = t(interfaceLanguage, "noticeConfirmTransfer");
        else showNotice(t(interfaceLanguage, "noticeConfirmTransfer"), rect);
      }
    } catch (error) {
      if (pendingCloud?.id === id) {
        window.clearTimeout(pendingCloud.timer);
        pendingCloud = undefined;
      }
      setFailure(error instanceof Error ? error.message : t(interfaceLanguage, "errorConfirmOpen"));
    }
    return;
  }

  const cached = translatedTextCache.get(key);
  if (cached) {
    if (selectionMode) showSelectionResult(cached.text, sourceLanguage, targetLanguage, cached.engine);
    else if (target) {
      showTranslationOutput(target, cached.text, sourceLanguage, targetLanguage, cached.engine);
      hideBadge();
    }
    return;
  }

  if (!translatorApi) {
    offerCloud(t(interfaceLanguage, "noticeChromeModelsUnavailable"));
    return;
  }

  const availability = pairAvailability.get(pairKey(sourceLanguage, targetLanguage));
  if (availability?.status === "unavailable" && Date.now() - availability.checkedAt >= AVAILABILITY_RETRY_MS) {
    pairAvailability.delete(pairKey(sourceLanguage, targetLanguage));
    primeTranslatorPair(sourceLanguage, targetLanguage);
  } else if (availability?.status === "unavailable") {
    offerCloud(t(interfaceLanguage, "noticePairUnsupported"));
    return;
  }

  setProgress(t(interfaceLanguage, "progressModelLoading"));
  const pair = { sourceLanguage, targetLanguage };
  let translatorPromise = translatorInstances.get(pairKey(sourceLanguage, targetLanguage));

  if (!translatorPromise) {
    try {
      // Creating the model here keeps Chrome's user-activation requirement tied to this click.
      const controller = new AbortController();
      translatorControllers.set(pairKey(sourceLanguage, targetLanguage), controller);
      translatorPromise = withTimeout(
        translatorApi.create({
          ...pair,
          signal: controller.signal,
          monitor(monitor) {
            monitor.addEventListener("downloadprogress", (event) => {
              const percent = Math.round(event.loaded * 100);
              setProgress(t(interfaceLanguage, "progressModelPercent", { percent }));
            });
          },
        }),
        MODEL_TIMEOUT_MS,
        () => controller.abort(),
      );
      translatorInstances.set(pairKey(sourceLanguage, targetLanguage), translatorPromise);
    } catch {
      offerCloud(t(interfaceLanguage, "noticeModelStartFailed"));
      return;
    }
  }

  try {
    const translator = await translatorPromise;
    setProgress(t(interfaceLanguage, "progressTranslating"));
    const operation = new AbortController();
    operationControllers.add(operation);
    let translated: string;
    try {
      translated = await withTimeout(translator.translate(text, { signal: operation.signal }), MODEL_TIMEOUT_MS, () =>
        operation.abort(),
      );
    } finally {
      operationControllers.delete(operation);
    }
    if (!valid()) return;
    remember(translatedTextCache, key, { text: translated, engine: "Browser" }, 200);
    if (selectionMode) showSelectionResult(translated, sourceLanguage, targetLanguage, "Browser");
    else if (target) showTranslationOutput(target, translated, sourceLanguage, targetLanguage, "Browser");

    badge.disabled = false;
    badge.dataset.loading = "false";
    badgeAction.textContent = t(interfaceLanguage, "badgeTranslated");
    if (!selectionMode)
      window.setTimeout(() => {
        if (version === interactionVersion) hideBadge();
      }, 500);
  } catch (error) {
    const pairId = pairKey(sourceLanguage, targetLanguage);
    if (translatorInstances.get(pairId) === translatorPromise) {
      translatorControllers.get(pairId)?.abort();
      translatorControllers.delete(pairId);
      translatorInstances.delete(pairId);
    }
    offerCloud(
      error instanceof TimeoutError
        ? t(interfaceLanguage, "noticeTimeout")
        : t(interfaceLanguage, "noticeTranslationFailed"),
    );
  }
}

badge.addEventListener("click", (event) => {
  event.stopPropagation();
  if (cloudOffer && !event.isTrusted) return;
  void translateCurrent();
});

selectionAction.addEventListener("click", (event) => {
  event.stopPropagation();
  if (cloudOffer && !event.isTrusted) return;
  void translateCurrent();
});

function closeSelection(): void {
  interactionVersion += 1;
  window.clearTimeout(selectionCardTimer);
  selectionCard.hidden = true;
  activeSelection = undefined;
  isSelectionMode = false;
  const restore = selectionReturnFocus;
  selectionReturnFocus = undefined;
  if (restore?.isConnected && restore !== document.body) restore.focus({ preventScroll: true });
}
shadow.querySelector<HTMLButtonElement>("#close-card")!.addEventListener("click", closeSelection);
shadow.addEventListener("keydown", (event) => {
  if (event instanceof KeyboardEvent && event.key === "Escape" && !selectionCard.hidden) {
    event.preventDefault();
    event.stopPropagation();
    closeSelection();
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && activeSelection && !event.composedPath().includes(host)) closeSelection();
});
document.addEventListener(
  "pointerdown",
  (event) => {
    if (selectionCard.hidden || event.composedPath().includes(host)) return;
    closeSelection();
  },
  true,
);

host.addEventListener("pointerenter", () => {
  window.clearTimeout(hideTimer);
});
host.addEventListener("pointerleave", scheduleHide);

document.addEventListener(
  "pointerover",
  (event) => {
    const candidate = candidateFromTarget(event.target);
    if (!candidate || !isActive() || !selectionCard.hidden) return;
    window.clearTimeout(hideTimer);
    if (candidate === activeTarget) return;
    interactionVersion += 1;
    window.clearTimeout(hoverTimer);
    activeTarget = candidate;
    activeSelection = undefined;
    isSelectionMode = false;
    if (badge.hidden === false) badge.dataset.visible = "false";
    hoverTimer = window.setTimeout(() => void handleHover(candidate), 280);
  },
  true,
);

document.addEventListener(
  "pointerout",
  (event) => {
    const related = event.relatedTarget;
    const source = event.target instanceof Node ? event.target : null;
    const candidate = activeTarget;
    if (!candidate || !source || !(candidate === source || candidate.contains(source))) return;
    // Entering a child of the same paragraph is not leaving the paragraph.
    if (related instanceof Node && (candidate.contains(related) || host.contains(related))) return;
    window.clearTimeout(hoverTimer);
    scheduleHide();
  },
  true,
);

document.addEventListener("focusin", (event) => {
  if (!isActive() || !selectionCard.hidden || event.composedPath().includes(host)) return;
  const candidate = candidateFromTarget(event.target);
  if (!candidate) return;
  interactionVersion += 1;
  activeTarget = candidate;
  window.clearTimeout(hoverTimer);
  hoverTimer = window.setTimeout(() => void handleHover(candidate), 280);
});

document.addEventListener("mouseup", (event) => {
  if (event.composedPath().includes(host)) return;
  window.setTimeout(() => {
    const selection = window.getSelection();
    const text = selection?.toString().trim() ?? "";
    if (text.length < 24 || text.length > 2400) return;
    const clean = cleanForAnalysis(text);
    if (clean.length < 20 || [...clean.matchAll(/\p{L}/gu)].length < 16) return;
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    if (!range || !isSafeSelection(range)) return;
    openSelection(text, range.getBoundingClientRect());
  }, 0);
});

function isSafeSelection(range: Range): boolean {
  const node = range.commonAncestorContainer;
  const element = node instanceof Element ? node : node.parentElement;
  if (!element || element.closest(SKIP_SELECTOR) || (element instanceof HTMLElement && element.isContentEditable))
    return false;
  return !range.cloneContents().querySelector(SKIP_SELECTOR);
}

function handleSelectionShortcut(): void {
  const selection = window.getSelection();
  const text = selection?.toString().trim() ?? "";
  const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
  if (!isActive()) return;
  if (text.length >= 24 && text.length <= 2400 && range && isSafeSelection(range))
    openSelection(text, range.getBoundingClientRect(), true);
  else showNotice(t(interfaceLanguage, "noticeSelectTextFirst"));
}

let pendingShortcut = false;

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const type = messageType(message);
  if (type === "DEEPL_JOB_CHECK") {
    const request = message as DeeplJobCheckRequest;
    sendResponse({ valid: Boolean(pendingCloud && pendingCloud.id === request.id && pendingCloud.valid()) });
    return;
  }
  if (type === "DEEPL_JOB_RESULT") {
    const result = message as DeeplJobResultMessage;
    if (pendingCloud && pendingCloud.id === result.id) {
      const job = pendingCloud;
      window.clearTimeout(job.timer);
      pendingCloud = undefined;
      job.complete(
        typeof result.text === "string" ? result.text : undefined,
        typeof result.error === "string" || typeof result.errorCode === "string"
          ? localizeError(interfaceLanguage, {
              error: typeof result.error === "string" ? result.error : undefined,
              errorCode: typeof result.errorCode === "string" ? result.errorCode : undefined,
              errorParams: result.errorParams,
            })
          : undefined,
      );
    }
    return;
  }
  if (type === "GET_HOST") {
    const response: GetHostResponse = { hostname: location.hostname, ready: initialized };
    sendResponse(response);
    return;
  }
  if (type === "SELECTION_SHORTCUT") {
    if (!initialized) {
      pendingShortcut = true;
      return;
    }
    handleSelectionShortcut();
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "sync" || !changes[SETTINGS_KEY]) return;
  const previous = settings;
  settings = normalizeSettings(changes[SETTINGS_KEY].newValue);
  refreshInterface();
  observationVersion += 1;
  interactionVersion += 1;
  window.clearTimeout(selectionCardTimer);
  detectedTextCache.clear();
  if (previous.cloudFallback && !settings.cloudFallback) {
    for (const [key, entry] of translatedTextCache) if (entry.engine === "DeepL") translatedTextCache.delete(key);
    cloudOffer = undefined;
    if (pendingCloud) window.clearTimeout(pendingCloud.timer);
    pendingCloud = undefined;
  }
  if (!isActive()) {
    stopObserving();
  } else {
    if (
      previous.translationMode !== settings.translationMode ||
      previous.targetMode !== settings.targetMode ||
      previous.targetLanguage !== settings.targetLanguage ||
      previous.interfaceLanguage !== settings.interfaceLanguage ||
      JSON.stringify(previous.excludedLanguages) !== JSON.stringify(settings.excludedLanguages)
    )
      clearOutputs();
    for (const [target, output] of outputRegistry) {
      const translation = output.shadowRoot?.querySelector<HTMLElement>("#translation");
      if (translation) {
        translation.style.setProperty("--translation-color", effectiveTranslationColor(target.parentElement ?? target));
        translation.dataset.italic = String(settings.appearance.italic);
        translation.dataset.divider = String(settings.appearance.divider);
        translation.dataset.frame = String(settings.appearance.frame);
      }
      const restore = output.shadowRoot?.querySelector<HTMLButtonElement>("#restore");
      if (restore) restore.textContent = t(interfaceLanguage, "outputRestore");
    }
    window.clearTimeout(hoverTimer);
    window.clearTimeout(hideTimer);
    hideBadge();
    badge.hidden = true;
    selectionCard.hidden = true;
  }
});

if (typeof window.matchMedia === "function") {
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    for (const [target, output] of outputRegistry) {
      output.shadowRoot
        ?.querySelector<HTMLElement>("#translation")
        ?.style.setProperty("--translation-color", effectiveTranslationColor(target.parentElement ?? target));
    }
    if (!selectionResult.hidden) selectionResult.style.color = effectiveTranslationColor(selectionCard);
  });
}

const mutationObserver = new MutationObserver((records) => {
  if (!isActive()) return;
  // Strong references are necessary for restoring outputs on pause; release them
  // when virtualized feeds discard the original nodes.
  if (records.some((record) => record.removedNodes.length > 0)) {
    for (const [target, output] of outputRegistry) {
      if (!target.isConnected || !output.isConnected || target.nextElementSibling !== output) restoreOutput(target);
    }
  }
  for (const record of records) {
    const element = record.target instanceof Element ? record.target : record.target.parentElement;
    if (element?.closest("#lesesteg-overlay, [data-lesesteg-ui], [data-lesesteg-output]")) continue;
    const parent = element?.closest<HTMLElement>(CANDIDATE_SELECTOR);
    if (parent && !parent.dataset.lesestegOutput && outputRegistry.has(parent)) restoreOutput(parent);
  }
  if (outputRegistry.size === 0) pauseObserver();
});

// The observer is only needed while translation outputs exist on the page, so
// pages without an open translation pay no callback cost for DOM mutations.
function startObserving(): void {
  if (isObserving || !isActive() || !document.body) return;
  isObserving = true;
  mutationObserver.observe(document.body, { childList: true, characterData: true, subtree: true });
}

function pauseObserver(): void {
  if (!isObserving) return;
  isObserving = false;
  mutationObserver.disconnect();
}

function stopObserving(): void {
  isObserving = false;
  observationVersion += 1;
  interactionVersion += 1;
  mutationObserver.disconnect();
  detectorController?.abort();
  detectorController = undefined;
  detectorPromise = undefined;
  for (const controller of translatorControllers.values()) controller.abort();
  for (const controller of operationControllers) controller.abort();
  translatorControllers.clear();
  translatorInstances.clear();
  operationControllers.clear();
  pairAvailability.clear();
  window.clearTimeout(hoverTimer);
  window.clearTimeout(hideTimer);
  window.clearTimeout(noticeTimer);
  window.clearTimeout(selectionCardTimer);
  notice.hidden = true;
  hideBadge();
  badge.disabled = false;
  badge.hidden = true;
  selectionCard.hidden = true;
  clearOutputs();
  detectedTextCache.clear();
  translatedTextCache.clear();
  cloudOffer = undefined;
  if (pendingCloud) window.clearTimeout(pendingCloud.timer);
  pendingCloud = undefined;
}

async function initialize(): Promise<void> {
  try {
    const response = (await chrome.runtime.sendMessage({
      type: "GET_SETTINGS",
    } satisfies GetSettingsRequest)) as GetSettingsResponse;
    if (response?.error) throw new Error(response.error);
    settings = normalizeSettings(response?.settings);
    uiLanguage = response?.uiLanguage || chrome.i18n.getUILanguage() || navigator.language;
    refreshInterface();
  } catch {
    // Fail closed: never scan a site if saved privacy settings could not be read.
    settings = { ...DEFAULT_SETTINGS, enabled: false };
    uiLanguage = navigator.language || "de";
    refreshInterface();
  }

  initialized = true;
  if (pendingShortcut) {
    pendingShortcut = false;
    handleSelectionShortcut();
  }
}

void initialize();
