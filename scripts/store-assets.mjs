// Generate Chrome Web Store and Edge Add-ons assets from the built extension.
// CHROME_PATH=/path/to/chrome npm run chrome:assets
import { chromium } from "playwright-core";
import { createServer } from "node:https";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { copyFile, cp, mkdtemp, rm, mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { requireChromeAi } from "./lib/chrome-ai.mjs";

const executablePath = process.env.CHROME_PATH;
if (!executablePath) throw new Error("Set CHROME_PATH to Chrome/Chromium. Build the extension first.");
const ext = resolve(process.env.EXTENSION_PATH || "extension/dist");
const output = resolve("chrome");
await rm(join(output, "screenshots"), { recursive: true, force: true });
await mkdir(join(output, "screenshots", "de"), { recursive: true });
await mkdir(join(output, "screenshots", "en"), { recursive: true });

const articleStyle = `
  :root { --ink:#1e2b23; --muted:#5f6d62; --paper:#fbfaf4; --accent:#2f5a3e; --line:#e4e5da; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--paper); color:var(--ink); font-family:Georgia,"Times New Roman",serif; }
  ::selection { background:#52745f; color:#fff; }
  header { display:flex; justify-content:space-between; align-items:center; padding:25px 56px; border-bottom:1px solid var(--line); font-family:"Segoe UI",system-ui,sans-serif; }
  .brand { font-size:13px; font-weight:800; letter-spacing:.2em; }
  nav { display:flex; gap:28px; color:var(--muted); font-size:11px; font-weight:650; letter-spacing:.12em; text-transform:uppercase; }
  main { max-width:800px; margin:0 auto; padding:50px 40px 80px; }
  .kicker { margin:0 0 16px; color:var(--accent); font-family:"Segoe UI",system-ui,sans-serif; font-size:11px; font-weight:750; letter-spacing:.17em; text-transform:uppercase; }
  h1 { margin:0 0 16px; font-size:50px; font-weight:600; line-height:1.07; letter-spacing:-.02em; }
  .dek { margin:0 0 22px; color:var(--muted); font-size:20px; line-height:1.5; }
  .byline { margin:0 0 30px; padding-top:16px; border-top:1px solid var(--line); color:var(--muted); font-family:"Segoe UI",system-ui,sans-serif; font-size:12px; font-weight:650; }
  p { margin:0 0 22px; font-size:19px; line-height:1.72; }
  figure { height:190px; margin:30px 0; border-radius:14px; overflow:hidden; background:radial-gradient(120% 160% at 15% 20%,#e7eee0 0,#c6d8c3 42%,#9cbaa1 78%,#6f9479 100%); }
  @media (prefers-color-scheme: dark) {
    :root { --ink:#e9f0e7; --muted:#aab8ab; --paper:#141c17; --accent:#a9cba7; --line:#2b3a30; }
    figure { background:radial-gradient(120% 160% at 15% 20%,#31463a 0,#26382d 45%,#1b2a21 100%); }
  }
`;

const articles = {
  de: {
    interfaceLanguage: "de",
    targetLanguage: "de",
    sourceLanguage: "en",
    html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>The Continent</title><style>${articleStyle}</style></head><body>
      <header><div class="brand">THE CONTINENT</div><nav><span>Essays</span><span>Culture</span><span>Travel</span></nav></header>
      <main><article>
        <p class="kicker">Essay · 6 min read</p>
        <h1>Why we still read in other languages</h1>
        <p class="dek">A quiet case for keeping the original close.</p>
        <div class="byline">By Mara Lind · December 11, 2026</div>
        <p id="lead">Most people keep a second language at arm's length: a wall of unfamiliar words between them and the page. Reading should not feel like a test.</p>
        <figure></figure>
        <p id="second">A quiet tool can change that. Instead of leaving the page, you read the original and the translation together, in the same rhythm.</p>
        <p id="third">The best translations do not interrupt. They sit beside the text, ready when you need them, and disappear when you don't.</p>
      </article></main></body></html>`,
    translations: {
      "Most people keep a second language at arm's length: a wall of unfamiliar words between them and the page. Reading should not feel like a test.":
        "Die meisten Menschen halten eine zweite Sprache auf Abstand: eine Wand aus fremden Wörtern zwischen ihnen und der Seite. Lesen sollte sich nicht wie eine Prüfung anfühlen.",
      "A quiet tool can change that. Instead of leaving the page, you read the original and the translation together, in the same rhythm.":
        "Ein leises Werkzeug kann das ändern. Statt die Seite zu verlassen, liest du Original und Übersetzung zusammen – im selben Rhythmus.",
      "The best translations do not interrupt. They sit beside the text, ready when you need them, and disappear when you don't.":
        "Die besten Übersetzungen unterbrechen nicht. Sie stehen neben dem Text, bereit, wenn du sie brauchst, und verschwinden, wenn nicht.",
    },
  },
  en: {
    interfaceLanguage: "en",
    targetLanguage: "en",
    sourceLanguage: "de",
    html: `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Der Kontinent</title><style>${articleStyle}</style></head><body>
      <header><div class="brand">DER KONTINENT</div><nav><span>Essays</span><span>Kultur</span><span>Reisen</span></nav></header>
      <main><article>
        <p class="kicker">Essay · 6 Minuten</p>
        <h1>Warum wir noch in anderen Sprachen lesen</h1>
        <p class="dek">Ein leises Plädoyer dafür, das Original in der Nähe zu behalten.</p>
        <div class="byline">Von Mara Lind · 11. Dezember 2026</div>
        <p id="lead">Die meisten Menschen halten eine zweite Sprache auf Abstand: eine Wand aus fremden Wörtern zwischen ihnen und der Seite. Lesen sollte sich nicht wie eine Prüfung anfühlen.</p>
        <figure></figure>
        <p id="second">Ein leises Werkzeug kann das ändern. Statt die Seite zu verlassen, liest du Original und Übersetzung zusammen – im selben Rhythmus.</p>
        <p id="third">Die besten Übersetzungen unterbrechen nicht. Sie stehen neben dem Text, bereit, wenn du sie brauchst, und verschwinden, wenn nicht.</p>
      </article></main></body></html>`,
    translations: {
      "Die meisten Menschen halten eine zweite Sprache auf Abstand: eine Wand aus fremden Wörtern zwischen ihnen und der Seite. Lesen sollte sich nicht wie eine Prüfung anfühlen.":
        "Most people keep a second language at arm's length: a wall of unfamiliar words between them and the page. Reading should not feel like a test.",
      "Ein leises Werkzeug kann das ändern. Statt die Seite zu verlassen, liest du Original und Übersetzung zusammen – im selben Rhythmus.":
        "A quiet tool can change that. Instead of leaving the page, you read the original and the translation together, in the same rhythm.",
      "Die besten Übersetzungen unterbrechen nicht. Sie stehen neben dem Text, bereit, wenn du sie brauchst, und verschwinden, wenn nicht.":
        "The best translations do not interrupt. They sit beside the text, ready when you need them, and disappear when you don't.",
    },
  },
};

const captions = {
  de: {
    inline: ["Lesen, ohne die Seite zu verlassen", "Original und Übersetzung im selben Fluss."],
    selection: ["Markieren. Verstehen. Weiterlesen.", "Die Auswahlkarte übersetzt, ohne den Artikel zu verlassen."],
    popup: ["Alles Wichtige im Popup", "Zielsprache, Darstellung und Website-Regel mit einem Klick."],
    settings: ["Einstellungen, die mitdenken", "Sprache, Regeln und Darstellung an einem Ort."],
    dark: ["Ruhig, auch im Dunkeln", "Derselbe Lesefluss, passend zum System."],
  },
  en: {
    inline: ["Read without leaving the page", "Original and translation in the same flow."],
    selection: ["Select. Understand. Keep reading.", "The selection card translates without leaving the article."],
    popup: ["Everything important in the popup", "Target language, display and site rule in one click."],
    settings: ["Settings that keep up", "Language, rules and appearance in one place."],
    dark: ["Calm, even in the dark", "The same reading flow, matched to your system."],
  },
};

const profile = await mkdtemp(join(tmpdir(), "lesesteg-store-"));
const tls = join(profile, "tls");
await mkdir(tls, { recursive: true });
execFileSync("openssl", [
  "req",
  "-x509",
  "-newkey",
  "rsa:2048",
  "-sha256",
  "-days",
  "2",
  "-nodes",
  "-keyout",
  join(tls, "key.pem"),
  "-out",
  join(tls, "cert.pem"),
  "-subj",
  "/CN=thecontinent.example",
  "-addext",
  "subjectAltName=DNS:thecontinent.example",
]);
const server = createServer(
  { key: readFileSync(join(tls, "key.pem")), cert: readFileSync(join(tls, "cert.pem")) },
  (req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(req.url === "/de" ? articles.en.html : articles.de.html);
  },
);
await new Promise((resolveListen) => server.listen(0, "127.0.0.1", resolveListen));
const port = server.address().port;

let context;
const origin = "https://thecontinent.example";

async function setSettings(page, lang) {
  const article = articles[lang];
  await page.goto(`chrome-extension://__ID__/options/options.html`.replace("__ID__", context.__extensionId));
  await page.evaluate(
    async ({ interfaceLanguage, targetLanguage }) => {
      await chrome.runtime.sendMessage({
        type: "PATCH_SETTINGS",
        patch: {
          interfaceLanguage,
          targetMode: "fixed",
          targetLanguage,
          translationMode: "inline",
          cloudFallback: false,
          confidenceThreshold: 0.6,
          appearance: { color: "#b9d5b8", italic: false, divider: true, frame: false },
        },
      });
    },
    { interfaceLanguage: article.interfaceLanguage, targetLanguage: article.targetLanguage },
  );
  await page.waitForTimeout(200);
}

async function openArticle(lang, path = lang === "en" ? "/de" : "/") {
  const article = articles[lang];
  const page = await context.newPage();
  await page.setViewportSize({ width: 1280, height: 800 });
  const cdp = await context.newCDPSession(page);
  const worlds = [];
  cdp.on("Runtime.executionContextCreated", (event) => worlds.push(event.context));
  await cdp.send("Runtime.enable");
  await page.goto(`${origin}:${port}${path}`);
  await page.waitForSelector("#lesesteg-overlay");
  const world = worlds.find((item) => item.origin === `chrome-extension://${context.__extensionId}`);
  assert.ok(world, "extension world not found");
  await requireChromeAi(cdp, world.id);
  const normalized = Object.fromEntries(
    Object.entries(article.translations).map(([key, value]) => [key.replace(/\s+/g, " ").trim(), value]),
  );
  const result = await cdp.send("Runtime.evaluate", {
    contextId: world.id,
    returnByValue: true,
    expression: `(() => {
      const map = ${JSON.stringify(normalized)};
      const normalize = (value) => value.replace(/\\s+/g, " ").trim();
      window.__translationCount = 0;
      Translator.availability = async () => "available";
      Translator.create = async () => ({ translate: async (text) => { window.__translationCount++; return map[normalize(text)] ?? text; } });
      LanguageDetector.availability = async () => "available";
      LanguageDetector.create = async () => ({ detect: async () => [{ detectedLanguage: ${JSON.stringify(article.sourceLanguage)}, confidence: 0.99 }] });
      return true;
    })()`,
  });
  assert.equal(result.result.value, true);
  await page.waitForTimeout(300);
  return page;
}

async function translateInline(page) {
  const lead = page.locator("#lead");
  await lead.hover();
  const badge = page.locator("#lesesteg-overlay >> #translate-badge");
  await page.waitForFunction(
    () => {
      const element = document.querySelector("#lesesteg-overlay")?.shadowRoot?.querySelector("#translate-badge");
      return element && !element.hidden && element.dataset.visible === "true";
    },
    null,
    { timeout: 5000 },
  );
  await badge.click();
  await page.waitForSelector("[data-lesesteg-output]");
  await page.mouse.move(4, 4);
  await page.waitForTimeout(700);
}

async function screenshot(page, path) {
  await page.screenshot({ path, animations: "disabled" });
}

async function openNativePopup() {
  const worker = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker"));
  await worker.evaluate(() => chrome.action.openPopup());
  let target;
  for (let attempt = 0; attempt < 40; attempt++) {
    const targets = await context.__cdp.send("Target.getTargets");
    target = targets.targetInfos.find(
      (item) => item.url === `chrome-extension://${context.__extensionId}/popup/popup.html`,
    );
    if (target) break;
    await new Promise((resolveWait) => setTimeout(resolveWait, 100));
  }
  assert.ok(target, "native popup did not appear");
  const { sessionId } = await context.__cdp.send("Target.attachToTarget", {
    targetId: target.targetId,
    flatten: false,
  });
  let sequence = 0;
  const callbacks = new Map();
  const listener = (event) => {
    const message = JSON.parse(event.message);
    const waiter = callbacks.get(message.id);
    if (!waiter) return;
    callbacks.delete(message.id);
    if (message.error) waiter.reject(new Error(message.error.message));
    else waiter.resolve(message.result);
  };
  context.__cdp.on("Target.receivedMessageFromTarget", listener);
  const rpc = (method, params = {}) =>
    new Promise((resolveRpc, rejectRpc) => {
      const request = ++sequence;
      callbacks.set(request, { resolve: resolveRpc, reject: rejectRpc });
      context.__cdp
        .send("Target.sendMessageToTarget", { sessionId, message: JSON.stringify({ id: request, method, params }) })
        .catch(rejectRpc);
    });
  await rpc("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-color-scheme", value: "dark" }],
  });
  await new Promise((resolveWait) => setTimeout(resolveWait, 400));
  const image = await rpc("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  await rpc("Runtime.evaluate", { expression: "window.close()" }).catch(() => {});
  context.__cdp.off("Target.receivedMessageFromTarget", listener);
  return image.data;
}

async function composePopup(pngBase64, lang) {
  const [title, subtitle] = captions[lang].popup;
  const page = await context.newPage();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
    * { box-sizing: border-box; }
    body { margin:0; width:1280px; height:800px; overflow:hidden; background:
      radial-gradient(900px 600px at 12% 8%, #3f6249 0, #294634 48%, #1a2d21 100%);
      color:#f3f6ee; font-family:"Segoe UI",system-ui,sans-serif; }
    .wrap { display:flex; align-items:center; gap:78px; height:100%; padding:0 96px; }
    .copy { width:520px; }
    .kicker { margin:0 0 18px; color:#b9d5b8; font-size:12px; font-weight:750; letter-spacing:.18em; text-transform:uppercase; }
    h2 { margin:0 0 18px; font-family:Georgia,serif; font-size:52px; font-weight:500; line-height:1.08; letter-spacing:-.02em; }
    p { margin:0; max-width:460px; color:#c9d8c9; font-size:19px; line-height:1.55; }
    .mark { display:flex; align-items:center; gap:12px; margin-top:42px; color:#e8f1e5; font-size:13px; font-weight:700; letter-spacing:.14em; }
    .mark svg { width:30px; height:30px; stroke:#b9d5b8; fill:none; stroke-width:1.6; }
    .shot { position:relative; flex:none; width:430px; }
    .shot img { display:block; width:100%; height:auto; border-radius:18px; box-shadow:0 38px 90px #000000b0, 0 0 0 1px #c7ddc380, 0 0 70px #c7ddc340; }
  </style></head><body><div class="wrap"><div class="copy">
    <p class="kicker">LESESTEG</p><h2>${title}</h2><p>${subtitle}</p>
    <div class="mark"><svg viewBox="0 0 32 32"><path d="M16 3.5a12.5 12.5 0 1 0 0 25 12.5 12.5 0 0 0 0-25Z"/><path d="M5.8 12.2h20.4M5.8 19.8h20.4M16 3.7c3.1 3.2 4.7 7.3 4.7 12.3s-1.6 9.1-4.7 12.3C12.9 25.1 11.3 21 11.3 16s1.6-9.1 4.7-12.3Z"/><path d="m22.5 23.5 5.2 5.2"/></svg><span>LESESTEG · BROWSER</span></div>
  </div><div class="shot"><img src="data:image/png;base64,${pngBase64}"></div></div></body></html>`);
  await page.screenshot({
    path: join(output, "screenshots", lang, "03-popup-dark-1280x800.png"),
    animations: "disabled",
  });
  await page.close();
}

async function promo() {
  const page = await context.newPage();
  await page.setViewportSize({ width: 440, height: 280 });
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
    * { box-sizing:border-box; }
    body { margin:0; width:440px; height:280px; overflow:hidden; background:
      radial-gradient(320px 260px at 88% 0%, #3c6249 0, #24402f 45%, #16281d 100%);
      color:#f2f6ec; font-family:"Segoe UI",system-ui,sans-serif; }
    .tile { position:relative; height:100%; padding:30px 32px; }
    .top { display:flex; align-items:center; gap:11px; }
    .top svg { width:34px; height:34px; fill:none; stroke:#bcd7ba; stroke-width:1.6; }
    .name { font-size:22px; font-weight:650; letter-spacing:-.01em; }
    h1 { margin:34px 0 10px; font-family:Georgia,serif; font-size:34px; font-weight:500; line-height:1.08; letter-spacing:-.02em; }
    p { margin:0; max-width:320px; color:#c9d8c7; font-size:13px; line-height:1.5; }
    .chip { position:absolute; left:32px; bottom:28px; padding:6px 10px; border:1px solid #ffffff2b; border-radius:999px; color:#dfeadb; font-size:10px; font-weight:700; letter-spacing:.1em; text-transform:uppercase; }
  </style></head><body><div class="tile">
    <div class="top"><svg viewBox="0 0 32 32"><path d="M16 3.5a12.5 12.5 0 1 0 0 25 12.5 12.5 0 0 0 0-25Z"/><path d="M5.8 12.2h20.4M5.8 19.8h20.4M16 3.7c3.1 3.2 4.7 7.3 4.7 12.3s-1.6 9.1-4.7 12.3C12.9 25.1 11.3 21 11.3 16s1.6-9.1 4.7-12.3Z"/><path d="m22.5 23.5 5.2 5.2"/></svg><span class="name">Lesesteg</span></div>
    <h1>Read across languages.</h1>
    <p>Local-first translation while you read. For Chromium desktop, no account.</p>
    <span class="chip">For Chromium · local by default</span>
  </div></body></html>`);
  await page.screenshot({ path: join(output, "promo-tile-440x280.png"), animations: "disabled" });
  await page.close();
}

try {
  context = await chromium.launchPersistentContext(profile, {
    executablePath,
    headless: true,
    colorScheme: "dark",
    locale: "de-DE",
    viewport: { width: 1280, height: 800 },
    args: [
      "--no-sandbox",
      `--disable-extensions-except=${ext}`,
      `--load-extension=${ext}`,
      "--host-resolver-rules=MAP thecontinent.example 127.0.0.1",
      "--ignore-certificate-errors",
    ],
  });
  const worker = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker"));
  context.__extensionId = new URL(worker.url()).host;
  context.__cdp = await context.newCDPSession(await context.newPage());

  for (const lang of ["de", "en"]) {
    const settings = await context.newPage();
    await settings.setViewportSize({ width: 1280, height: 800 });
    await setSettings(settings, lang);
    await settings.close();

    const inline = await openArticle(lang);
    await translateInline(inline);
    await screenshot(inline, join(output, "screenshots", lang, "01-inline-dark-1280x800.png"));

    const selection = await openArticle(lang);
    await selection.evaluate(() => {
      const range = document.createRange();
      range.selectNodeContents(document.querySelector("#second"));
      const current = getSelection();
      current.removeAllRanges();
      current.addRange(range);
      document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    });
    await selection.locator("#lesesteg-overlay >> #selection-card").waitFor({ state: "visible" });
    const action = selection.locator("#lesesteg-overlay >> #selection-action");
    await selection.waitForFunction(
      () => {
        const button = document.querySelector("#lesesteg-overlay")?.shadowRoot?.querySelector("#selection-action");
        return button && !button.disabled && !button.hidden;
      },
      null,
      { timeout: 5000 },
    );
    await action.click();
    await selection.locator("#lesesteg-overlay >> #selection-result").waitFor({ state: "visible" });
    await screenshot(selection, join(output, "screenshots", lang, "02-selection-dark-1280x800.png"));

    await inline.bringToFront();
    const popupPng = await openNativePopup();
    await composePopup(popupPng, lang);

    const options = await context.newPage();
    await options.setViewportSize({ width: 1280, height: 800 });
    await options.goto(`chrome-extension://${context.__extensionId}/options/options.html`);
    await options.locator("#target-mode").waitFor();
    await screenshot(options, join(output, "screenshots", lang, "04-settings-dark-1280x800.png"));

    await Promise.all([inline, selection, options].map((page) => page.close()));
  }

  await promo();
  const edgeOutput = resolve("edge");
  await rm(join(edgeOutput, "screenshots"), { recursive: true, force: true });
  await cp(join(output, "screenshots"), join(edgeOutput, "screenshots"), { recursive: true });
  await copyFile(join(output, "promo-tile-440x280.png"), join(edgeOutput, "promo-tile-440x280.png"));
  console.log("Store assets written to chrome/ and edge/ (four dark screenshots per language + promo tile).");
} finally {
  if (context) {
    await context.__cdp?.detach().catch(() => {});
    await context.close();
  }
  server.close();
  await rm(profile, { recursive: true, force: true });
}
