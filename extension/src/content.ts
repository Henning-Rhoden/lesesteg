import {
  DEFAULT_SETTINGS,
  isDomainAllowed,
  normalizeLanguage,
  normalizeSettings,
  SETTINGS_KEY,
} from "./shared/settings";
import { withTimeout } from "./shared/async";
import { localizeError, type ErrorPayload } from "./shared/errors";
import { localizeElement, resolveInterfaceLanguage, t, type Locale } from "./shared/i18n";
import { fillLanguageSelect, languageName } from "./shared/languages";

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

interface Detection {
  language: string;
  confidence: number;
  method: "model" | "heuristic" | "manual";
}

interface SettingsResponse {
  settings?: unknown;
  uiLanguage?: string;
  error?: string;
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
  "[data-lingolens-ui]",
  "#lingolens-overlay",
].join(",");

const detectorApi = (globalThis as typeof globalThis & { LanguageDetector?: DetectorAPI }).LanguageDetector;
const translatorApi = (globalThis as typeof globalThis & { Translator?: TranslatorAPI }).Translator;

const detectedTextCache = new Map<string, Detection | null>();
const translatedTextCache = new Map<string, { text: string; engine: "Chrome" | "DeepL" }>();
const translatorInstances = new Map<string, Promise<TranslatorInstance>>();
const pairAvailability = new Map<string, { status: string; checkedAt: number }>();
const translatorControllers = new Map<string, AbortController>();
const operationControllers = new Set<AbortController>();
const MODEL_TIMEOUT_MS = 120_000;
const AVAILABILITY_TIMEOUT_MS = 8_000;
const DETECTION_TIMEOUT_MS = 8_000;
const AVAILABILITY_RETRY_MS = 15_000;
const pairAvailabilityPending = new Map<string, Promise<string>>();
let candidateRegistry = new WeakSet<HTMLElement>();
const queuedElements = new WeakSet<HTMLElement>();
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
let isObserving = false;
let interactionVersion = 0;
let cloudOffer: { version: number; text: string } | undefined;
let pendingCloud:
  { id: string; valid: () => boolean; complete: (text?: string, error?: string) => void; timer: number } | undefined;
let lastDetectorAvailability: string | undefined;
let observationVersion = 0;

const detectorQueue: HTMLElement[] = [];
let detectorJobs = 0;

function cleanForAnalysis(text: string): string {
  return text
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/www\.\S+/gi, " ")
    .replace(/@[\p{L}\p{N}_]+/gu, " ")
    .replace(/#[\p{L}\p{N}_-]+/gu, " ")
    .replace(/\p{Extended_Pictographic}/gu, " ")
    .replace(/[\u2000-\u206f\u2e00-\u2e7f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// The exact input is part of the identity: URLs, case and later characters matter.
function cacheKey(text: string): string {
  return text;
}

function remember<K, V>(cache: Map<K, V>, key: K, value: V, max: number): void {
  cache.delete(key);
  cache.set(key, value);
  while (cache.size > max) cache.delete(cache.keys().next().value!);
}

type RgbColor = [number, number, number];

function parseCssColor(value: string): [number, number, number, number] | null {
  const match = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec(value);
  if (!match) return null;
  const alphaText = match[4];
  const alpha = alphaText?.endsWith("%") ? Number.parseFloat(alphaText) / 100 : Number.parseFloat(alphaText ?? "1");
  return [Number(match[1]), Number(match[2]), Number(match[3]), Math.min(1, Math.max(0, alpha))];
}

function hexToRgb(value: string): RgbColor {
  const match = /^#([0-9a-f]{6})$/i.exec(value);
  if (!match) return [82, 116, 95];
  const number = Number.parseInt(match[1], 16);
  return [(number >> 16) & 255, (number >> 8) & 255, number & 255];
}

function rgbToHex(color: RgbColor): string {
  return `#${color.map((channel) => Math.round(channel).toString(16).padStart(2, "0")).join("")}`;
}

function linearChannel(value: number): number {
  const channel = value / 255;
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance([red, green, blue]: RgbColor): number {
  return 0.2126 * linearChannel(red) + 0.7152 * linearChannel(green) + 0.0722 * linearChannel(blue);
}

function contrastRatio(first: RgbColor, second: RgbColor): number {
  const firstLuminance = relativeLuminance(first);
  const secondLuminance = relativeLuminance(second);
  return (Math.max(firstLuminance, secondLuminance) + 0.05) / (Math.min(firstLuminance, secondLuminance) + 0.05);
}

// Translation output is inserted next to the target, so the target's parent is its backdrop.
function backdropColor(element: Element): RgbColor {
  const layers: Array<[number, number, number, number]> = [];
  let node: Element | null = element;
  while (node) {
    const parsed = parseCssColor(getComputedStyle(node).backgroundColor);
    if (parsed && parsed[3] > 0) {
      layers.push(parsed);
      if (parsed[3] >= 0.999) break;
    }
    node = node.parentElement;
  }
  let color: RgbColor = [255, 255, 255];
  for (const [red, green, blue, alpha] of layers.reverse()) {
    color = [
      red * alpha + color[0] * (1 - alpha),
      green * alpha + color[1] * (1 - alpha),
      blue * alpha + color[2] * (1 - alpha),
    ];
  }
  return color;
}

const MIN_TRANSLATION_CONTRAST = 4.5;

function readableTranslationColor(preferred: string, backdrop: RgbColor): string {
  const base = hexToRgb(preferred);
  if (contrastRatio(base, backdrop) >= MIN_TRANSLATION_CONTRAST) return preferred;
  const black: RgbColor = [0, 0, 0];
  const white: RgbColor = [255, 255, 255];
  const goal = contrastRatio(black, backdrop) >= contrastRatio(white, backdrop) ? black : white;
  let low = 0;
  let high = 1;
  for (let step = 0; step < 16; step++) {
    const mix = (low + high) / 2;
    const candidate: RgbColor = [
      base[0] + (goal[0] - base[0]) * mix,
      base[1] + (goal[1] - base[1]) * mix,
      base[2] + (goal[2] - base[2]) * mix,
    ];
    if (contrastRatio(candidate, backdrop) >= MIN_TRANSLATION_CONTRAST) high = mix;
    else low = mix;
  }
  return rgbToHex([
    base[0] + (goal[0] - base[0]) * high,
    base[1] + (goal[1] - base[1]) * high,
    base[2] + (goal[2] - base[2]) * high,
  ]);
}

function effectiveTranslationColor(anchor?: Element | null): string {
  const preferred = settings.appearance.color;
  const element = anchor?.isConnected ? anchor : (document.body ?? document.documentElement);
  return readableTranslationColor(preferred, backdropColor(element));
}

function isActive(): boolean {
  return initialized && settings.enabled && isDomainAllowed(settings, location.hostname);
}

function estimatedLanguage(text: string): Detection | null {
  const value = text.toLowerCase();
  const letters = [...value.matchAll(/\p{L}/gu)].length;
  if (letters < 12) return null;

  const scriptHints: Array<[RegExp, string, number]> = [[/\p{Script=Hiragana}|\p{Script=Katakana}/gu, "ja", 0.86]];

  for (const [pattern, language, confidence] of scriptHints) {
    const matches = [...value.matchAll(pattern)].length;
    if (matches / letters > 0.25) return { language, confidence, method: "heuristic" };
  }

  const words = value.match(/[a-z\u00c0-\u024f]+(?:'[a-z]+)?/g) ?? [];
  if (words.length < 4) return null;

  const vocabularies: Record<string, string[]> = {
    en: [
      "the",
      "and",
      "this",
      "that",
      "with",
      "from",
      "you",
      "your",
      "they",
      "their",
      "what",
      "when",
      "where",
      "have",
      "has",
      "will",
      "would",
      "there",
      "about",
      "just",
      "really",
      "because",
      "people",
      "think",
      "love",
      "know",
      "not",
      "for",
      "are",
      "was",
      "were",
      "been",
      "but",
      "all",
      "can",
      "our",
      "out",
      "who",
      "how",
      "one",
      "more",
      "time",
      "new",
      "great",
      "like",
      "some",
      "into",
      "than",
      "it's",
      "don't",
      "we're",
    ],
    es: [
      "que",
      "los",
      "las",
      "una",
      "uno",
      "con",
      "para",
      "por",
      "como",
      "pero",
      "esto",
      "esta",
      "este",
      "muy",
      "todo",
      "bien",
      "desde",
      "sobre",
      "porque",
      "cuando",
      "donde",
      "tambien",
      "ahora",
      "gracias",
      "tengo",
      "puede",
      "entre",
      "hacer",
      "ser",
      "estoy",
      "son",
      "del",
      "nos",
      "ella",
      "ellos",
      "aqui",
      "mejor",
      "gente",
      "mucho",
      "algo",
      "sus",
      "mi",
      "sin",
    ],
    fr: [
      "les",
      "des",
      "une",
      "dans",
      "avec",
      "pour",
      "pas",
      "mais",
      "que",
      "qui",
      "est",
      "sont",
      "nous",
      "vous",
      "sur",
      "plus",
      "comme",
      "cette",
      "tout",
      "bien",
      "parce",
      "quand",
      "fait",
      "très",
      "aussi",
      "mon",
      "leur",
      "votre",
      "être",
      "avoir",
      "merci",
      "c'est",
      "j'aime",
      "encore",
      "monde",
      "peut",
      "depuis",
      "beaucoup",
      "alors",
      "chez",
      "même",
    ],
    it: [
      "che",
      "con",
      "per",
      "una",
      "uno",
      "gli",
      "della",
      "sono",
      "come",
      "questa",
      "questo",
      "molto",
      "anche",
      "tutto",
      "bene",
      "grazie",
      "quando",
      "dove",
      "perché",
      "più",
      "non",
      "nel",
      "delle",
      "essere",
      "avere",
      "loro",
      "oggi",
      "sempre",
      "fare",
      "proprio",
      "ancora",
      "davvero",
      "tutti",
      "dopo",
      "sulla",
      "quello",
      "nostro",
      "suo",
      "così",
      "posso",
    ],
    pt: [
      "que",
      "com",
      "uma",
      "para",
      "por",
      "mais",
      "como",
      "mas",
      "isso",
      "essa",
      "este",
      "muito",
      "também",
      "tudo",
      "bem",
      "obrigado",
      "quando",
      "onde",
      "porque",
      "não",
      "são",
      "pelo",
      "pela",
      "ser",
      "ter",
      "hoje",
      "sempre",
      "ainda",
      "gente",
      "sobre",
      "fazer",
      "você",
      "vocês",
      "nossa",
      "meu",
      "seu",
      "muito",
      "agora",
      "então",
      "assim",
      "entre",
    ],
    nl: [
      "het",
      "een",
      "voor",
      "met",
      "van",
      "dat",
      "dit",
      "niet",
      "maar",
      "ook",
      "zijn",
      "was",
      "worden",
      "deze",
      "naar",
      "heel",
      "meer",
      "mijn",
      "jouw",
      "over",
      "omdat",
      "waar",
      "goed",
      "dank",
      "vandaag",
      "mensen",
      "zoals",
      "heeft",
      "hebben",
      "alles",
      "nog",
      "wel",
      "hier",
      "daar",
      "weer",
      "kan",
      "veel",
      "mooi",
      "onze",
      "jullie",
    ],
    de: [
      "und",
      "der",
      "die",
      "das",
      "ein",
      "eine",
      "mit",
      "für",
      "nicht",
      "ist",
      "sind",
      "auch",
      "aber",
      "wie",
      "was",
      "auf",
      "bei",
      "noch",
      "schon",
      "über",
      "weil",
      "wenn",
      "wird",
      "werden",
      "kann",
      "diese",
      "dieser",
      "euch",
      "wir",
      "uns",
      "heute",
      "danke",
      "ganz",
      "mehr",
      "viele",
      "gute",
      "einen",
      "einer",
      "meine",
      "deine",
      "ihr",
      "alle",
      "hier",
      "dort",
    ],
  };

  const scores = Object.entries(vocabularies).map(([language, vocabulary]) => {
    const wordsFound = new Set(words.filter((word) => vocabulary.includes(word)));
    const accentBoost =
      language === "es" && /[ñ¿¡]/i.test(value)
        ? 2
        : language === "fr" && /[œç]/i.test(value)
          ? 2
          : language === "de" && /[ßäöü]/i.test(value)
            ? 2
            : 0;
    return { language, hits: wordsFound.size + accentBoost };
  });

  scores.sort((a, b) => b.hits - a.hits);
  const [top, runnerUp] = scores;
  if (!top || top.hits < 3 || top.hits - (runnerUp?.hits ?? 0) < 2) return null;

  const confidence = Math.min(0.88, 0.43 + top.hits * 0.075 + (top.hits - (runnerUp?.hits ?? 0)) * 0.025);
  return { language: top.language, confidence, method: "heuristic" };
}

function getTargetLanguage(): string {
  return settings.targetMode === "system"
    ? normalizeLanguage(uiLanguage || navigator.language)
    : normalizeLanguage(settings.targetLanguage);
}

function isLanguageIgnored(language: string): boolean {
  const normalized = normalizeLanguage(language);
  return (
    normalized === getTargetLanguage() ||
    settings.excludedLanguages.some((excluded) => normalizeLanguage(excluded) === normalized)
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
  if (element.closest("[data-lingolens-output]") || element.querySelector(SKIP_SELECTOR)) return false;

  const text = element.innerText?.trim() ?? "";
  if (text.length < 24 || text.length > 2400) return false;
  const clean = cleanForAnalysis(text);
  const letters = [...clean.matchAll(/\p{L}/gu)].length;
  return clean.length >= 20 && letters >= 16;
}

function queueElement(element: HTMLElement): void {
  if (!isActive() || queuedElements.has(element)) return;
  queuedElements.add(element);
  detectorQueue.push(element);
  void runDetectorQueue();
}

async function runDetectorQueue(): Promise<void> {
  if (detectorJobs >= 2 || !isActive()) return;
  detectorJobs += 1;
  try {
    while (detectorQueue.length && isActive()) {
      const element = detectorQueue.shift();
      if (!element) continue;
      queuedElements.delete(element);
      if (!isCandidateEligible(element)) continue;
      await detectText(element.innerText);
    }
  } finally {
    detectorJobs -= 1;
    if (detectorQueue.length && detectorJobs < 2 && isActive()) void runDetectorQueue();
  }
}

const observer = new IntersectionObserver(
  (entries) => {
    if (!isActive()) return;
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      queueElement(entry.target as HTMLElement);
    }
  },
  { rootMargin: "180px 0px", threshold: 0.01 },
);

function registerElement(element: HTMLElement): void {
  if (candidateRegistry.has(element) || !element.matches(CANDIDATE_SELECTOR)) return;
  if (element.closest(SKIP_SELECTOR) || element.closest("[data-lingolens-output]")) return;
  candidateRegistry.add(element);
  observer.observe(element);
}

function registerTree(root: ParentNode): void {
  if (root instanceof HTMLElement) registerElement(root);
  for (const candidate of root.querySelectorAll<HTMLElement>(CANDIDATE_SELECTOR)) {
    registerElement(candidate);
  }
}

const host = document.createElement("div");
host.id = "lingolens-overlay";
host.dataset.lingolensUi = "true";
host.style.setProperty("all", "initial", "important");
host.style.setProperty("position", "fixed", "important");
host.style.setProperty("inset", "0", "important");
host.style.setProperty("z-index", "2147483647", "important");
host.style.setProperty("pointer-events", "none", "important");
const shadow = host.attachShadow({ mode: "open" });
shadow.innerHTML = `
  <style>
    :host { all: initial; color-scheme: light dark; font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
    *, *::before, *::after { box-sizing: border-box; }
    .badge { position: fixed; display: inline-flex; align-items: center; gap: 11px; min-height: 41px; padding: 0 14px; color: #f4f8ef; background: #25442e; border: 1px solid #496b50; border-radius: 11px; box-shadow: 0 10px 28px #15251c38; cursor: pointer; pointer-events: auto; white-space: nowrap; opacity: 0; transform: translateY(5px); transition: opacity 160ms ease, transform 160ms ease, background 160ms ease; }
    .badge[data-visible="true"] { opacity: 1; transform: translateY(0); }
    .badge:hover { background: #354d3d; }
    .languages { display: inline-flex; align-items: center; gap: 7px; font-size: 11px; font-weight: 750; letter-spacing: .04em; }
    .arrow { color: #a5c19d; font-size: 13px; }
    .action { padding-left: 10px; color: #c8d6c5; border-left: 1px solid #ffffff35; font-size: 11px; font-weight: 650; }
    .badge[data-loading="true"] .action { color: #e9d891; }
    .notice, .selection-card { position: fixed; width: min(330px, calc(100vw - 24px)); padding: 16px; color: #25342b; background: #fafaf5; border: 1px solid #dce8d9; border-radius: 15px; box-shadow: 0 18px 48px #17271d35; pointer-events: auto; }
    .notice { width: auto; max-width: 330px; padding: 11px 14px; color: #f5f4ec; background: #293d30; border-color: #405848; font-size: 12px; line-height: 1.45; }
    .selection-card { font-family: ui-sans-serif, system-ui, sans-serif; display: grid; gap: 11px; max-height: calc(100vh - 20px); overflow-y: auto; overscroll-behavior: contain; }
    .selection-head { display: flex; align-items: center; justify-content: space-between; color: #2a3e31; font-size: 11px; font-weight: 750; }
    .close { display: grid; width: 32px; height: 32px; place-items: center; color: #788378; background: transparent; border: 0; border-radius: 50%; cursor: pointer; font-size: 17px; line-height: 1; }
    .close:hover { color: #25392b; background: #e9ede4; }
    .selection-original { max-height: 72px; overflow: auto; color: #4c6252; font-size: 13px; line-height: 1.5; }
    .selection-status { color: #4c6252; font-size: 13px; }
    .selection-result { padding-top: 10px; color: #355c40; border-top: 1px solid #e1e5dc; font-size: 12px; line-height: 1.6; }
    .selection-action { min-height: 35px; padding: 0 11px; color: #f6f5ec; background: #294d33; border: 0; border-radius: 9px; cursor: pointer; font-size: 12px; font-weight: 700; }
    .selection-action:disabled { opacity: .55; cursor: wait; }
    #selection-source { width: 100%; padding: 6px; font: inherit; color: #25342b; background: #ffffff; border: 1px solid #b7c9b8; border-radius: 8px; color-scheme: light; }
    #selection-source option { color: #25342b; background: #ffffff; }
    button:focus-visible, select:focus-visible { outline: 2px solid #86b78d; outline-offset: 3px; }
    [hidden] { display: none !important; }
    @media (prefers-reduced-motion: reduce) { *, *::before, *::after { transition: none !important; } }
    @media (forced-colors: active) { .selection-card, .badge, .selection-action, #selection-source { border: 1px solid CanvasText; } button:focus-visible, select:focus-visible { outline-color: Highlight; } }
    @media (prefers-color-scheme: dark) {
      .selection-card { color: #e9eee8; background: #202a23; border-color: #3b493f; }
      .selection-head { color: #edf1e8; }
      .selection-original, .selection-status { color: #adb9ad; }
      .selection-result { color: #b1d1b5; border-color: #3b493f; }
      #selection-source { color: #e9eee8; background: #202a23; border-color: #3b493f; color-scheme: dark; }
      #selection-source option { color: #e9eee8; background: #202a23; }
      .close { color: #c0cbbf; }
      .close:hover { color: #fff; background: #35443a; }
    }
  </style>
  <button class="badge" id="translate-badge" type="button" data-i18n-aria-label="badgeAria" aria-label="Translate text" hidden>
    <span class="languages"><span id="source-language">EN</span><span class="arrow">→</span><span id="target-language">DE</span></span>
    <span class="action" id="badge-action">Translate</span>
  </button>
  <section class="selection-card" id="selection-card" data-i18n-aria-label="selectionCardAria" aria-label="Translate selected text" hidden>
    <header class="selection-head"><span>LingoLens</span><button class="close" id="close-card" type="button" data-i18n-aria-label="close" aria-label="Close">×</button></header>
    <div class="selection-original" id="selection-original"></div>
    <div class="selection-status" id="selection-status" role="status"></div>
    <label for="selection-source" class="selection-status" data-i18n="selectionSourceLabel">Source language (optional)</label>
    <select id="selection-source" data-i18n-aria-label="selectionSourceAria" aria-label="Source language"></select>
    <button class="selection-action" id="prepare-detector" type="button" data-i18n="prepareDetector" hidden>Download more accurate language detection</button>
    <div class="selection-result" id="selection-result" role="status" hidden></div>
    <button class="selection-action" id="selection-action" type="button">Translate</button>
  </section>
  <div class="notice" id="notice" role="status" hidden></div>
`;
document.documentElement.append(host);

const badge = shadow.querySelector<HTMLButtonElement>("#translate-badge")!;
const sourceLanguageText = shadow.querySelector<HTMLElement>("#source-language")!;
const targetLanguageText = shadow.querySelector<HTMLElement>("#target-language")!;
const badgeAction = shadow.querySelector<HTMLElement>("#badge-action")!;
const selectionCard = shadow.querySelector<HTMLElement>("#selection-card")!;
const selectionOriginal = shadow.querySelector<HTMLElement>("#selection-original")!;
const selectionStatus = shadow.querySelector<HTMLElement>("#selection-status")!;
const selectionResult = shadow.querySelector<HTMLElement>("#selection-result")!;
const selectionAction = shadow.querySelector<HTMLButtonElement>("#selection-action")!;
const prepareDetector = shadow.querySelector<HTMLButtonElement>("#prepare-detector")!;
const selectionSource = shadow.querySelector<HTMLSelectElement>("#selection-source")!;
const notice = shadow.querySelector<HTMLElement>("#notice")!;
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
  const left = rect ? clamp(rect.left, 10, window.innerWidth - 340) : window.innerWidth - 340;
  const top = rect ? clamp(rect.bottom + 10, 10, window.innerHeight - 60) : 18;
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

  const showCard = (): void => {
    if (version !== interactionVersion || !isActive() || activeSelection !== selectedText) return;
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
}

function clearOutputs(): void {
  for (const target of [...outputRegistry.keys()]) restoreOutput(target);
}

function showTranslationOutput(
  target: HTMLElement,
  translated: string,
  sourceLanguage: string,
  targetLanguage: string,
  engine: "Chrome" | "DeepL",
): void {
  let output = outputRegistry.get(target);
  if (!output) {
    output = document.createElement("div");
    output.dataset.lingolensOutput = "true";
    output.style.setProperty("display", "block", "important");
    output.style.setProperty("position", "relative", "important");
    output.style.setProperty("z-index", "1", "important");
    output.style.setProperty("margin", "10px 0 0", "important");
    output.style.setProperty("font", "inherit", "important");
    output.style.setProperty("line-height", "inherit", "important");

    const outputShadow = output.attachShadow({ mode: "open" });
    outputShadow.innerHTML = `
      <style>
        :host { all: initial; display:block; font-family: inherit; }
        .translation { display:block; padding: 9px 0 2px; color: var(--translation-color, #52745f); font-family: inherit; font-size: 0.96em; font-weight: 500; line-height: 1.55; }
        .translation[data-divider="true"] { border-top: 1px solid color-mix(in srgb, var(--translation-color, #52745f) 28%, transparent); }
        .translation[data-frame="true"] { border: 1px solid color-mix(in srgb, var(--translation-color, #52745f) 50%, transparent); border-radius: 6px; padding: 10px; }
        .translation[data-italic="true"] .text { font-style: italic; }
        .label { display:block; margin-bottom:3px; color: color-mix(in srgb, var(--translation-color, #52745f) 75%, #7b8178); font: 700 9px/1.4 Inter, ui-sans-serif, system-ui, sans-serif; letter-spacing:.08em; text-transform:uppercase; }
        .text { display:block; font: inherit; }
        .restore { margin-top:7px; padding:0; color:color-mix(in srgb, var(--translation-color, #52745f) 80%, #69756a); background:transparent; border:0; cursor:pointer; font:600 10px/1.4 Inter, ui-sans-serif, system-ui, sans-serif; text-decoration:underline; text-underline-offset:2px; }
      </style>
      <div class="translation" id="translation">
        <span class="label" id="label"></span>
        <span class="text" id="text"></span>
        <button class="restore" id="restore" type="button">${t(interfaceLanguage, "outputRestore")}</button>
      </div>
    `;

    const translation = outputShadow.querySelector<HTMLElement>("#translation")!;
    const label = outputShadow.querySelector<HTMLElement>("#label")!;
    const text = outputShadow.querySelector<HTMLElement>("#text")!;
    const restore = outputShadow.querySelector<HTMLButtonElement>("#restore")!;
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
  engine: "Chrome" | "DeepL",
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
      const response = (await chrome.runtime.sendMessage({
        type: "DEEPL_PREPARE",
        id,
        text,
        sourceLanguage,
        targetLanguage,
      })) as ErrorPayload;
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
    remember(translatedTextCache, key, { text: translated, engine: "Chrome" }, 200);
    if (selectionMode) showSelectionResult(translated, sourceLanguage, targetLanguage, "Chrome");
    else if (target) showTranslationOutput(target, translated, sourceLanguage, targetLanguage, "Chrome");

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
      error instanceof Error && error.message === "Zeitlimit erreicht"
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

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "DEEPL_JOB_CHECK") {
    sendResponse({ valid: Boolean(pendingCloud && pendingCloud.id === message.id && pendingCloud.valid()) });
    return;
  }
  if (message?.type === "DEEPL_JOB_RESULT") {
    if (pendingCloud && pendingCloud.id === message.id) {
      const job = pendingCloud;
      window.clearTimeout(job.timer);
      pendingCloud = undefined;
      job.complete(
        typeof message.text === "string" ? message.text : undefined,
        typeof message.error === "string" || typeof message.errorCode === "string"
          ? localizeError(interfaceLanguage, {
              error: typeof message.error === "string" ? message.error : undefined,
              errorCode: typeof message.errorCode === "string" ? message.errorCode : undefined,
              errorParams: message.errorParams,
            })
          : undefined,
      );
    }
    return;
  }
  if (message?.type === "GET_HOST") {
    sendResponse({ hostname: location.hostname });
    return;
  }
  if (message?.type === "SELECTION_SHORTCUT") {
    const selection = window.getSelection();
    const text = selection?.toString().trim() ?? "";
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    if (!isActive()) return;
    if (text.length >= 24 && text.length <= 2400 && range && isSafeSelection(range))
      openSelection(text, range.getBoundingClientRect(), true);
    else showNotice(t(interfaceLanguage, "noticeSelectTextFirst"));
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "sync" || !changes[SETTINGS_KEY]) return;
  const previous = settings;
  settings = normalizeSettings(changes[SETTINGS_KEY].newValue);
  refreshInterface();
  observationVersion += 1;
  interactionVersion += 1;
  detectedTextCache.clear();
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
    }
    window.clearTimeout(hoverTimer);
    window.clearTimeout(hideTimer);
    hideBadge();
    badge.hidden = true;
    selectionCard.hidden = true;
    startObserving();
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
    if (element?.closest("#lingolens-overlay, [data-lingolens-ui], [data-lingolens-output]")) continue;
    for (const node of record.addedNodes) {
      if (
        node instanceof HTMLElement &&
        (node.id === "lingolens-overlay" || node.dataset.lingolensUi || node.dataset.lingolensOutput)
      )
        continue;
      if (node instanceof HTMLElement) registerTree(node);
    }
    const parent = element?.closest<HTMLElement>(CANDIDATE_SELECTOR);
    if (parent && !parent.dataset.lingolensOutput) {
      if (outputRegistry.has(parent)) restoreOutput(parent);
      observer.unobserve(parent);
      observer.observe(parent);
    }
  }
});

function startObserving(): void {
  if (isObserving || !isActive() || !document.body) return;
  isObserving = true;
  registerTree(document.body);
  mutationObserver.observe(document.body, { childList: true, characterData: true, subtree: true });
}

function stopObserving(): void {
  isObserving = false;
  observationVersion += 1;
  interactionVersion += 1;
  mutationObserver.disconnect();
  observer.disconnect();
  detectorController?.abort();
  detectorController = undefined;
  detectorPromise = undefined;
  for (const controller of translatorControllers.values()) controller.abort();
  for (const controller of operationControllers) controller.abort();
  translatorControllers.clear();
  translatorInstances.clear();
  operationControllers.clear();
  pairAvailability.clear();
  candidateRegistry = new WeakSet<HTMLElement>();
  for (const item of detectorQueue) queuedElements.delete(item);
  detectorQueue.length = 0;
  window.clearTimeout(hoverTimer);
  window.clearTimeout(hideTimer);
  window.clearTimeout(noticeTimer);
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
    const response = (await chrome.runtime.sendMessage({ type: "GET_SETTINGS" })) as SettingsResponse;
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
  startObserving();
}

void initialize();
