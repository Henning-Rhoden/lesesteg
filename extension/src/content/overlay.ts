export interface OverlayElements {
  host: HTMLDivElement;
  shadow: ShadowRoot;
  badge: HTMLButtonElement;
  sourceLanguageText: HTMLElement;
  targetLanguageText: HTMLElement;
  badgeAction: HTMLElement;
  selectionCard: HTMLElement;
  selectionOriginal: HTMLElement;
  selectionStatus: HTMLElement;
  selectionResult: HTMLElement;
  selectionAction: HTMLButtonElement;
  prepareDetector: HTMLButtonElement;
  selectionSource: HTMLSelectElement;
  notice: HTMLElement;
}

// Static markup only: all translated labels are written later through textContent
// by localizeElement() or the caller, so no dynamic string enters innerHTML.
export function createOverlay(): OverlayElements {
  const host = document.createElement("div");
  host.id = "lesesteg-overlay";
  host.dataset.lesestegUi = "true";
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
      .notice { width: auto; max-width: min(330px, calc(100vw - 20px)); padding: 11px 14px; color: #f5f4ec; background: #293d30; border-color: #405848; font-size: 12px; line-height: 1.45; }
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
    <section class="selection-card" id="selection-card" role="dialog" data-i18n-aria-label="selectionCardAria" aria-label="Translate selected text" hidden>
      <header class="selection-head"><span>Lesesteg</span><button class="close" id="close-card" type="button" data-i18n-aria-label="close" aria-label="Close">×</button></header>
      <div class="selection-original" id="selection-original"></div>
      <div class="selection-status" id="selection-status" role="status"></div>
      <label for="selection-source" class="selection-status" data-i18n="selectionSourceLabel">Source language (optional)</label>
      <select id="selection-source" data-i18n-aria-label="selectionSourceAria" aria-label="Source language"></select>
      <button class="selection-action" id="prepare-detector" type="button" data-i18n="prepareDetector" hidden>Download more accurate language detection</button>
      <div class="selection-result" id="selection-result" role="status" hidden></div>
      <button class="selection-action" id="selection-action" type="button"></button>
    </section>
    <div class="notice" id="notice" role="status" hidden></div>
  `;
  document.documentElement.append(host);

  return {
    host,
    shadow,
    badge: shadow.querySelector<HTMLButtonElement>("#translate-badge")!,
    sourceLanguageText: shadow.querySelector<HTMLElement>("#source-language")!,
    targetLanguageText: shadow.querySelector<HTMLElement>("#target-language")!,
    badgeAction: shadow.querySelector<HTMLElement>("#badge-action")!,
    selectionCard: shadow.querySelector<HTMLElement>("#selection-card")!,
    selectionOriginal: shadow.querySelector<HTMLElement>("#selection-original")!,
    selectionStatus: shadow.querySelector<HTMLElement>("#selection-status")!,
    selectionResult: shadow.querySelector<HTMLElement>("#selection-result")!,
    selectionAction: shadow.querySelector<HTMLButtonElement>("#selection-action")!,
    prepareDetector: shadow.querySelector<HTMLButtonElement>("#prepare-detector")!,
    selectionSource: shadow.querySelector<HTMLSelectElement>("#selection-source")!,
    notice: shadow.querySelector<HTMLElement>("#notice")!,
  };
}

export interface TranslationOutputElements {
  translation: HTMLElement;
  label: HTMLElement;
  text: HTMLElement;
  restore: HTMLButtonElement;
}

// Static markup only; the restore label is set through textContent by the caller.
export function createTranslationShadow(shadow: ShadowRoot): TranslationOutputElements {
  shadow.innerHTML = `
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
      <button class="restore" id="restore" type="button"></button>
    </div>
  `;
  return {
    translation: shadow.querySelector<HTMLElement>("#translation")!,
    label: shadow.querySelector<HTMLElement>("#label")!,
    text: shadow.querySelector<HTMLElement>("#text")!,
    restore: shadow.querySelector<HTMLButtonElement>("#restore")!,
  };
}
