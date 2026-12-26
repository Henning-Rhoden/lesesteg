import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { build } from "esbuild";
import { JSDOM } from "jsdom";

const source = (
  await build({
    entryPoints: ["extension/src/content.ts"],
    bundle: true,
    write: false,
    format: "iife",
    platform: "browser",
    target: "chrome120",
  })
).outputFiles[0].text;
const settingsSource = (
  await build({
    entryPoints: ["extension/src/shared/settings.ts"],
    bundle: true,
    write: false,
    format: "cjs",
    platform: "node",
  })
).outputFiles[0].text;
const mod = { exports: {} };
Function("module", "exports", settingsSource)(mod, mod.exports);
const { DEFAULT_SETTINGS, normalizeSettings, normalizeLanguage, languagesEqual, domainMatches, isDomainAllowed } =
  mod.exports;
const wait = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));
function colorChannels(value) {
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex) {
    const number = Number.parseInt(hex[1], 16);
    return [(number >> 16) & 255, (number >> 8) & 255, number & 255];
  }
  return (value.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
}
function contrastRatio(first, second) {
  const luminance = (value) => {
    const [red, green, blue] = colorChannels(value).map((channel) => {
      const normalized = channel / 255;
      return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const firstLuminance = luminance(first);
  const secondLuminance = luminance(second);
  return (Math.max(firstLuminance, secondLuminance) + 0.05) / (Math.min(firstLuminance, secondLuminance) + 0.05);
}
function deferred() {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
}
async function setup({ translator, detector, cloudFallback = false, settingsGate } = {}) {
  const dom = new JSDOM(
    '<!doctype html><html><body><p id="a">This is a sufficiently long sample text for translation.</p><p id="b">Another sufficiently long piece of text for translation.</p></body></html>',
    { url: "https://example.com/page", runScripts: "dangerously", pretendToBeVisual: true },
  );
  const w = dom.window;
  w.Range.prototype.getBoundingClientRect = () => ({
    left: 20,
    top: 20,
    right: 200,
    bottom: 60,
    width: 180,
    height: 40,
  });
  Object.defineProperty(w.HTMLElement.prototype, "innerText", {
    get() {
      return this.textContent;
    },
    configurable: true,
  });
  const changeListeners = [],
    messageListeners = [];
  const current = { ...DEFAULT_SETTINGS, targetMode: "fixed", targetLanguage: "de", cloudFallback };
  const calls = [];
  w.chrome = {
    i18n: { getUILanguage: () => "de" },
    runtime: {
      sendMessage: async (m) => {
        calls.push(m);
        if (m.type === "GET_SETTINGS")
          return settingsGate
            ? settingsGate.then(() => ({ settings: current, uiLanguage: "de" }))
            : { settings: current, uiLanguage: "de" };
        if (m.type === "DEEPL_PREPARE") return { ok: true };
      },
      onMessage: { addListener: (fn) => messageListeners.push(fn) },
    },
    storage: { onChanged: { addListener: (fn) => changeListeners.push(fn) } },
  };
  class IO {
    constructor(callback) {
      this.callback = callback;
      this.elements = new Set();
      IO.instance = this;
    }
    observe(el) {
      this.elements.add(el);
    }
    unobserve(el) {
      this.elements.delete(el);
    }
    disconnect() {
      this.elements.clear();
    }
    fire(el) {
      this.callback([{ target: el, isIntersecting: true }]);
    }
  }
  w.IntersectionObserver = IO;
  w.LanguageDetector = detector ?? {
    availability: async () => "available",
    create: async () => ({ detect: async () => [{ detectedLanguage: "en", confidence: 0.99 }] }),
  };
  if (translator !== null)
    w.Translator = translator ?? {
      availability: async () => "available",
      create: async () => ({ translate: async (text) => `DE: ${text}` }),
    };
  const NativeMutationObserver = w.MutationObserver;
  const observerCalls = { observe: 0, disconnect: 0 };
  w.MutationObserver = class extends NativeMutationObserver {
    observe(...args) {
      observerCalls.observe++;
      return super.observe(...args);
    }
    disconnect() {
      observerCalls.disconnect++;
      return super.disconnect();
    }
  };
  w.eval(source);
  await wait();
  function setSettings(patch) {
    Object.assign(current, patch);
    for (const fn of changeListeners) fn({ lesestegSettings: { newValue: { ...current } } }, "sync");
  }
  function select(el) {
    const range = w.document.createRange();
    range.selectNodeContents(el);
    const selection = w.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    w.document.dispatchEvent(new w.MouseEvent("mouseup", { bubbles: true }));
  }
  function ui(id) {
    return w.document.querySelector("#lesesteg-overlay").shadowRoot.querySelector(id);
  }
  return { w, dom, ui, calls, IO, setSettings, select, messageListeners, observerCalls };
}
test("settings normalize values, subdomains and block precedence", () => {
  assert.equal(domainMatches("a.example.com", "example.com"), true);
  assert.equal(domainMatches("badexample.com", "example.com"), false);
  const s = normalizeSettings({
    siteMode: "allowlist",
    allowedDomains: ["https://example.com/path"],
    blockedDomains: ["a.example.com"],
    confidenceThreshold: NaN,
  });
  assert.equal(isDomainAllowed(s, "example.com"), true);
  assert.equal(isDomainAllowed(s, "a.example.com"), false);
  assert.equal(isDomainAllowed(s, "other.com"), false);
  assert.equal(s.confidenceThreshold, DEFAULT_SETTINGS.confidenceThreshold);
  assert.equal(normalizeSettings({}).interfaceLanguage, "auto");
  assert.equal(normalizeSettings({ interfaceLanguage: "en" }).interfaceLanguage, "en");
  assert.equal(normalizeSettings({ interfaceLanguage: "fr" }).interfaceLanguage, "auto");
  assert.equal(normalizeLanguage("zh-TW"), "zh-Hant");
  assert.equal(normalizeLanguage("zh-HK"), "zh-Hant");
  assert.equal(normalizeLanguage("zh-Hant"), "zh-Hant");
  assert.equal(normalizeLanguage("zh-CN"), "zh");
  assert.equal(languagesEqual("zh", "zh-Hant"), true);
  assert.equal(languagesEqual("en", "en-US"), true);
  assert.equal(languagesEqual("en", "de"), false);
});
test("exact text cache preserves URLs and later characters", async () => {
  let translated = [];
  const x = await setup({
    translator: {
      availability: async () => "available",
      create: async () => ({
        translate: async (text) => {
          translated.push(text);
          return `Result ${text}`;
        },
      }),
    },
  });
  const a = x.w.document.querySelector("#a");
  for (const text of [
    "The very same long sentence at https://one.example end.",
    "The very same long sentence at https://two.example end.",
  ]) {
    a.textContent = text;
    x.select(a);
    await wait();
    x.ui("#selection-action").click();
    await wait();
  }
  assert.equal(translated.length, 2);
  assert.match(x.ui("#selection-result").textContent, /two\.example/);
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});
test("stale detection is ignored after selecting another text", async () => {
  const pending = deferred();
  const detector = {
    availability: async () => "available",
    create: async () => ({
      detect: (text) =>
        text.startsWith("This") ? pending.promise : Promise.resolve([{ detectedLanguage: "fr", confidence: 0.98 }]),
    }),
  };
  const x = await setup({ detector });
  x.select(x.w.document.querySelector("#a"));
  await wait();
  x.select(x.w.document.querySelector("#b"));
  await wait();
  pending.resolve([{ detectedLanguage: "en", confidence: 0.99 }]);
  await wait();
  assert.match(x.ui("#selection-status").textContent, /Französisch/);
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});
test("synthetic page clicks cannot open the DeepL confirmation", async () => {
  const x = await setup({ translator: null, cloudFallback: true });
  x.select(x.w.document.querySelector("#a"));
  await wait();
  x.ui("#selection-action").click();
  await wait();
  assert.match(x.ui("#selection-action").textContent, /DeepL-Bestätigung/);
  x.ui("#selection-action").click();
  await wait();
  assert.equal(x.calls.filter((m) => m.type === "DEEPL_PREPARE").length, 0);
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});
test("disabling blocks an in-flight result and closes the overlay", async () => {
  const pending = deferred();
  const x = await setup({
    translator: { availability: async () => "available", create: async () => ({ translate: () => pending.promise }) },
  });
  x.select(x.w.document.querySelector("#a"));
  await wait();
  x.ui("#selection-action").click();
  await wait();
  x.setSettings({ enabled: false });
  pending.resolve("must not appear");
  await wait();
  assert.equal(x.ui("#selection-card").hidden, true);
  assert.notEqual(x.ui("#selection-result").textContent, "must not appear");
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});
test("manual source language can be selected when detector has no result", async () => {
  const x = await setup({ detector: { availability: async () => "unavailable" } });
  const p = x.w.document.querySelector("#a");
  p.textContent = "Текст українською мовою для перевірки обробки перекладу.";
  x.select(p);
  await wait();
  assert.equal(x.ui("#selection-action").disabled, true);
  x.ui("#selection-source").value = "ru";
  x.ui("#selection-source").dispatchEvent(new x.w.Event("change"));
  assert.equal(x.ui("#selection-action").disabled, false);
  assert.match(x.ui("#selection-status").textContent, /manuell/);
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});
test("replacement restoration preserves original display priority on pause", async () => {
  const x = await setup();
  const p = x.w.document.querySelector("#a");
  p.style.setProperty("display", "block", "important");
  x.setSettings({ translationMode: "replace" });
  p.dispatchEvent(new x.w.MouseEvent("pointerover", { bubbles: true }));
  await wait(350);
  x.ui("#translate-badge").click();
  await wait();
  assert.equal(p.style.display, "none");
  x.setSettings({ enabled: false });
  assert.equal(p.style.display, "block");
  assert.equal(p.style.getPropertyPriority("display"), "important");
  assert.equal(x.w.document.querySelectorAll("[data-lesesteg-output]").length, 0);
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});
test("included source files are present", async () => {
  assert.ok((await readFile("extension/manifest.json", "utf8")).includes("optional_host_permissions"));
});

test("visible paragraphs are only detected after a real hover", async () => {
  let calls = 0;
  const detector = {
    availability: async () => "available",
    create: async () => ({
      detect: async () => {
        calls++;
        return [{ detectedLanguage: "en", confidence: 0.9 }];
      },
    }),
  };
  const x = await setup({ detector });
  await wait(60);
  assert.equal(calls, 0, "no paragraph may be detected before interaction");
  const a = x.w.document.querySelector("#a");
  a.dispatchEvent(new x.w.MouseEvent("pointerover", { bubbles: true }));
  await wait(350);
  assert.equal(calls, 1);
  assert.equal(x.ui("#translate-badge").hidden, false);
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});

test("downloadable detector can be started by explicit action and re-detects selection", async () => {
  let starts = 0;
  const detector = {
    availability: async () => "downloadable",
    create: async () => {
      starts++;
      return { detect: async () => [{ detectedLanguage: "fr", confidence: 0.97 }] };
    },
  };
  const x = await setup({ detector });
  x.select(x.w.document.querySelector("#a"));
  await wait();
  assert.equal(x.ui("#prepare-detector").hidden, false);
  assert.equal(starts, 0);
  x.ui("#prepare-detector").click();
  await wait(60);
  assert.equal(starts, 1);
  assert.match(x.ui("#selection-status").textContent, /Französisch/);
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});

test("selection rejects mixed-in code elements", async () => {
  const x = await setup();
  const p = x.w.document.querySelector("#a");
  p.innerHTML = "This is a long example containing <code>privateFunction()</code> and explanatory prose.";
  x.select(p);
  await wait();
  assert.equal(x.ui("#selection-card").hidden, true);
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});

test("moving between children of one paragraph keeps its hover timer", async () => {
  const x = await setup();
  const p = x.w.document.querySelector("#a");
  const span = x.w.document.createElement("span");
  span.textContent = " and a long continuation";
  p.append(span);
  p.dispatchEvent(new x.w.MouseEvent("pointerover", { bubbles: true }));
  await wait(60);
  p.dispatchEvent(new x.w.MouseEvent("pointerout", { bubbles: true, relatedTarget: span }));
  span.dispatchEvent(new x.w.MouseEvent("pointerover", { bubbles: true, relatedTarget: p }));
  await wait(380);
  assert.equal(x.ui("#translate-badge").hidden, false);
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});

test("automatic detection of the target language does not offer a translation", async () => {
  const x = await setup({
    detector: {
      availability: async () => "available",
      create: async () => ({ detect: async () => [{ detectedLanguage: "de", confidence: 0.99 }] }),
    },
  });
  const p = x.w.document.querySelector("#a");
  p.dispatchEvent(new x.w.MouseEvent("pointerover", { bubbles: true }));
  await wait(350);
  assert.equal(x.ui("#translate-badge").hidden, true);
  x.select(p);
  await wait();
  assert.equal(x.ui("#selection-card").hidden, true);
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});

test("automatic detection of an excluded language does not offer a translation", async () => {
  const x = await setup();
  x.setSettings({ excludedLanguages: ["en"] });
  const p = x.w.document.querySelector("#a");
  x.select(p);
  await wait();
  assert.equal(x.ui("#selection-card").hidden, true);
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});

test("uncertain detection keeps the selection card open for a manual choice", async () => {
  const x = await setup({
    detector: {
      availability: async () => "available",
      create: async () => ({ detect: async () => [{ detectedLanguage: "en", confidence: 0.1 }] }),
    },
  });
  const p = x.w.document.querySelector("#a");
  x.select(p);
  await wait();
  assert.equal(x.ui("#selection-card").hidden, false);
  assert.equal(x.ui("#selection-action").hidden, true);
  assert.match(x.ui("#selection-status").textContent, /nicht sicher erkannt/);
  x.ui("#selection-source").value = "fr";
  x.ui("#selection-source").dispatchEvent(new x.w.Event("change"));
  assert.equal(x.ui("#selection-action").hidden, false);
  assert.equal(x.ui("#selection-action").disabled, false);
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});

test("manual language selection cannot bypass exclusions", async () => {
  const x = await setup({
    detector: {
      availability: async () => "available",
      create: async () => ({ detect: async () => [{ detectedLanguage: "fr", confidence: 0.99 }] }),
    },
  });
  x.setSettings({ excludedLanguages: ["en"] });
  x.select(x.w.document.querySelector("#a"));
  await wait();
  assert.equal(x.ui("#selection-card").hidden, false);
  x.ui("#selection-source").value = "en";
  x.ui("#selection-source").dispatchEvent(new x.w.Event("change"));
  assert.equal(x.ui("#selection-action").disabled, true);
  assert.match(x.ui("#selection-status").textContent, /ausgeschlossen/);
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});

test("mutation observer only runs while translation output exists", async () => {
  const x = await setup();
  assert.equal(x.observerCalls.observe, 0, "observer must stay off before any translation");
  const p = x.w.document.querySelector("#a");
  p.dispatchEvent(new x.w.MouseEvent("pointerover", { bubbles: true }));
  await wait(350);
  x.ui("#translate-badge").click();
  await wait();
  assert.equal(x.observerCalls.observe, 1, "observer starts with the first translation output");
  const output = x.w.document.querySelector("[data-lesesteg-output]");
  assert.equal(output.shadowRoot.querySelector("#restore").textContent, "Original anzeigen");
  output.shadowRoot.querySelector("#restore").click();
  await wait();
  assert.ok(x.observerCalls.disconnect >= 1, "observer stops after the last output is removed");
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});

test("removed translated nodes are cleaned up instead of leaving orphan output", async () => {
  const x = await setup();
  const p = x.w.document.querySelector("#a");
  p.dispatchEvent(new x.w.MouseEvent("pointerover", { bubbles: true }));
  await wait(350);
  x.ui("#translate-badge").click();
  await wait();
  assert.equal(x.w.document.querySelectorAll("[data-lesesteg-output]").length, 1);
  p.remove();
  await wait();
  assert.equal(x.w.document.querySelectorAll("[data-lesesteg-output]").length, 0);
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});

test("restore resets the interaction so the same paragraph can be hovered immediately", async () => {
  const x = await setup();
  const p = x.w.document.querySelector("#a");
  p.dispatchEvent(new x.w.MouseEvent("pointerover", { bubbles: true }));
  await wait(350);
  x.ui("#translate-badge").click();
  await wait();
  x.w.document.querySelector("[data-lesesteg-output]").shadowRoot.querySelector("#restore").click();
  p.dispatchEvent(new x.w.MouseEvent("pointerover", { bubbles: true }));
  await wait(350);
  assert.equal(x.ui("#translate-badge").hidden, false);
  assert.equal(x.ui("#translate-badge").dataset.visible, "true");
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});

test("temporarily unavailable language pairs can be retried after cache expiry", async () => {
  let availability = "unavailable";
  let translations = 0;
  const x = await setup({
    translator: {
      availability: async () => availability,
      create: async () => ({
        translate: async () => {
          translations++;
          return "ok";
        },
      }),
    },
  });
  x.select(x.w.document.querySelector("#a"));
  await wait();
  x.ui("#selection-action").click();
  await wait();
  assert.match(x.ui("#selection-status").textContent, /nicht unterstützt/);
  availability = "available";
  const now = x.w.Date.now();
  x.w.Date.now = () => now + 16000;
  x.ui("#selection-action").click();
  await wait();
  assert.equal(translations, 1);
  assert.equal(x.ui("#selection-result").textContent, "ok");
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});

test("translation frame setting is applied to generated output", async () => {
  const x = await setup();
  x.setSettings({ appearance: { ...DEFAULT_SETTINGS.appearance, frame: true } });
  const p = x.w.document.querySelector("#a");
  p.dispatchEvent(new x.w.MouseEvent("pointerover", { bubbles: true }));
  await wait(350);
  x.ui("#translate-badge").click();
  await wait();
  assert.equal(
    x.w.document.querySelector("[data-lesesteg-output]").shadowRoot.querySelector("#translation").dataset.frame,
    "true",
  );
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});

test("translation color keeps contrast on light and dark page backgrounds", async () => {
  const x = await setup();
  x.w.document.body.style.backgroundColor = "#ffffff";
  const p = x.w.document.querySelector("#a");
  p.dispatchEvent(new x.w.MouseEvent("pointerover", { bubbles: true }));
  await wait(350);
  x.ui("#translate-badge").click();
  await wait();
  const translation = x.w.document.querySelector("[data-lesesteg-output]").shadowRoot.querySelector("#translation");
  assert.ok(contrastRatio(translation.style.getPropertyValue("--translation-color"), "#ffffff") >= 4.5);
  x.w.document.body.style.backgroundColor = "#111111";
  x.setSettings({ appearance: { ...DEFAULT_SETTINGS.appearance, italic: true } });
  await wait();
  assert.ok(contrastRatio(translation.style.getPropertyValue("--translation-color"), "#111111") >= 4.5);
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});

test("more-specific exceptions free only the intended subtree; equal or narrower blocks win", () => {
  let s = normalizeSettings({ blockedDomains: ["example.com"] });
  s = mod.exports.toggleDomain(s, "news.example.com");
  assert.equal(isDomainAllowed(s, "news.example.com"), true);
  assert.equal(isDomainAllowed(s, "child.news.example.com"), true);
  assert.equal(isDomainAllowed(s, "shop.example.com"), false);
  s = normalizeSettings({ ...s, blockedDomains: [...s.blockedDomains, "private.news.example.com"] });
  assert.equal(isDomainAllowed(s, "private.news.example.com"), false);
  s = normalizeSettings({ ...s, blockedDomains: [...s.blockedDomains, "news.example.com"] });
  assert.equal(isDomainAllowed(s, "news.example.com"), false);
});

test("domain exceptions do not bypass an explicit allowlist", () => {
  const s = normalizeSettings({
    blockedDomains: ["example.com"],
    domainExceptions: ["news.example.com"],
    siteMode: "allowlist",
    allowedDomains: ["other.example"],
  });
  assert.equal(isDomainAllowed(s, "news.example.com"), false);
});

test("canonical domain rules distinguish www, Unicode, trailing dots and IPv6", () => {
  assert.equal(isDomainAllowed(normalizeSettings({ blockedDomains: ["www.example.com"] }), "example.com"), true);
  assert.equal(isDomainAllowed(normalizeSettings({ blockedDomains: ["www.example.com"] }), "www.example.com"), false);
  assert.equal(isDomainAllowed(normalizeSettings({ blockedDomains: ["bücher.de"] }), "xn--bcher-kva.de"), false);
  assert.equal(isDomainAllowed(normalizeSettings({ blockedDomains: ["example.com."] }), "example.com"), false);
  const ip = normalizeSettings({ blockedDomains: ["[2001:db8::1]"] });
  assert.equal(isDomainAllowed(ip, "[2001:db8::1]"), false);
  assert.equal(isDomainAllowed(ip, "[2001:abcd::1]"), true);
  assert.equal(mod.exports.cleanDomain("bad domain"), "");
  assert.equal(mod.exports.cleanDomain("https://user@example.com"), "");
});

test("removing replacement output restores the original display and priority", async () => {
  const x = await setup();
  const p = x.w.document.querySelector("#a");
  p.style.setProperty("display", "block", "important");
  x.setSettings({ translationMode: "replace" });
  p.dispatchEvent(new x.w.MouseEvent("pointerover", { bubbles: true }));
  await wait(350);
  x.ui("#translate-badge").click();
  await wait();
  assert.equal(p.style.display, "none");
  x.w.document.querySelector("[data-lesesteg-output]").remove();
  await wait();
  assert.equal(p.style.display, "block");
  assert.equal(p.style.getPropertyPriority("display"), "important");
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});

test("selection rejects empty and plaintext-only editable ancestors", async () => {
  for (const attribute of ["", "plaintext-only", "true"]) {
    const x = await setup();
    const p = x.w.document.querySelector("#a");
    let d = x.w.document.createElement("div");
    d.setAttribute("contenteditable", attribute);
    p.parentNode.insertBefore(d, p);
    d.append(p);
    x.select(p);
    await wait();
    assert.equal(x.ui("#selection-card").hidden, true, attribute);
    x.setSettings({ enabled: false });
    await wait();
    x.dom.window.close();
  }
});

test("interface language override switches overlay copy to English", async () => {
  const x = await setup();
  x.setSettings({ interfaceLanguage: "en" });
  await wait();
  assert.equal(x.ui('#selection-source option[value="auto"]').textContent, "Detect automatically");
  x.select(x.w.document.querySelector("#a"));
  await wait();
  assert.match(x.ui("#selection-status").textContent, /English detected/);
  assert.match(x.ui("#selection-action").textContent, /Translate into German/);
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});

test("an older notice timer cannot hide a newer notice", async () => {
  const x = await setup({ translator: null });
  const scheduled = [];
  let nextTimer = 1;
  x.w.setTimeout = (callback, delay) => {
    scheduled.push({ id: nextTimer, callback, delay, canceled: false });
    return nextTimer++;
  };
  x.w.clearTimeout = (id) => {
    const entry = scheduled.find((item) => item.id === id);
    if (entry) entry.canceled = true;
  };

  x.w.document.querySelector("#a").dispatchEvent(new x.w.MouseEvent("pointerover", { bubbles: true }));
  await wait();
  scheduled.find((item) => item.delay === 280 && !item.canceled)?.callback();
  await wait();
  x.ui("#translate-badge").click();
  await wait();
  x.ui("#translate-badge").click();
  await wait();

  const noticeTimers = scheduled.filter((item) => item.delay === 3600);
  assert.equal(noticeTimers.length, 2);
  assert.equal(noticeTimers[0].canceled, true);
  assert.equal(noticeTimers[1].canceled, false);
  noticeTimers[1].callback();
  assert.equal(x.ui("#notice").hidden, true);
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});

test("traditional Chinese detection is excluded together with zh", async () => {
  const x = await setup({
    detector: {
      availability: async () => "available",
      create: async () => ({ detect: async () => [{ detectedLanguage: "zh-TW", confidence: 0.99 }] }),
    },
  });
  x.setSettings({ excludedLanguages: ["zh"] });
  x.select(x.w.document.querySelector("#a"));
  await wait();
  assert.equal(x.ui("#selection-card").hidden, true);
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});

test("a shortcut sent before settings load opens the card after initialization", async () => {
  const gate = deferred();
  const x = await setup({ settingsGate: gate.promise });
  const p = x.w.document.querySelector("#a");
  const range = x.w.document.createRange();
  range.selectNodeContents(p);
  const selection = x.w.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  x.messageListeners.at(-1)({ type: "SELECTION_SHORTCUT" }, {}, () => {});
  assert.equal(x.ui("#selection-card").hidden, true);
  gate.resolve();
  await wait(300);
  assert.equal(x.ui("#selection-card").hidden, false);
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});

test("GET_HOST reports readiness and a narrow-screen notice stays visible", async () => {
  const x = await setup();
  let host;
  x.messageListeners.at(-1)({ type: "GET_HOST" }, {}, (reply) => {
    host = reply;
  });
  assert.equal(host.hostname, "example.com");
  assert.equal(host.ready, true);
  Object.defineProperty(x.w, "innerWidth", { value: 320, configurable: true });
  x.messageListeners.at(-1)({ type: "SELECTION_SHORTCUT" }, {}, () => {});
  assert.equal(x.ui("#notice").hidden, false);
  assert.equal(x.ui("#notice").style.left, "10px");
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});

test("selection card becomes visible while a slow detector is still running", async () => {
  const pending = deferred();
  const x = await setup({
    detector: {
      availability: async () => "available",
      create: async () => ({ detect: () => pending.promise }),
    },
  });
  x.select(x.w.document.querySelector("#a"));
  await wait();
  assert.equal(x.ui("#selection-card").hidden, true);
  await wait(300);
  assert.equal(x.ui("#selection-card").hidden, false);
  assert.match(x.ui("#selection-status").textContent, /Spracherkennung/);
  pending.resolve([{ detectedLanguage: "en", confidence: 0.99 }]);
  await wait();
  x.setSettings({ enabled: false });
  await wait();
  x.dom.window.close();
});
