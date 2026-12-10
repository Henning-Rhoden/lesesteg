// Chromium regression of the 1.2 audit findings. Cloud network is mocked.
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
import { requireChromeAi } from "./lib/chrome-ai.mjs";
const executablePath = process.env.CHROME_PATH;
if (!executablePath) throw new Error("Set CHROME_PATH");
const html =
  '<!doctype html><style>p{padding:20px;margin:30px;width:600px}</style><p id="sample" style="display:block!important">The people and their friends are with us and they know this is the best way to enjoy the world together with everyone.</p><div contenteditable=""><p id="editable">The people and their friends are with us and they know this is the best way to enjoy the world together.</p></div>';
const server = createServer((_, r) => {
  r.setHeader("Content-Type", "text/html");
  r.end(html);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const profile = await mkdtemp(join(tmpdir(), "ll-audit-fixes-"));
let context;
try {
  const ext = resolve(process.env.EXTENSION_PATH || "extension/dist");
  context = await chromium.launchPersistentContext(profile, {
    executablePath,
    headless: true,
    args: ["--no-sandbox", `--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  const worker = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker"));
  const id = new URL(worker.url()).host;
  const opt = await context.newPage(),
    popup = await context.newPage();
  await opt.goto(`chrome-extension://${id}/src/options.html`);
  await popup.goto(`chrome-extension://${id}/src/popup.html`);
  await opt.waitForTimeout(300);
  await opt.evaluate(() => chrome.runtime.sendMessage({ type: "PATCH_SETTINGS", patch: { interfaceLanguage: "de" } }));
  await opt.locator("#excluded-languages").focus();
  await popup.locator("#target-mode").selectOption("fr");
  await opt.waitForFunction(() => document.querySelector("#target-mode").value === "fr");
  await opt.locator("#save-button").click();
  assert.equal(
    (await opt.evaluate(async () => (await chrome.storage.sync.get("lingolensSettings")).lingolensSettings)).targetMode,
    "fixed",
  );
  assert.equal(
    (await opt.evaluate(async () => (await chrome.storage.sync.get("lingolensSettings")).lingolensSettings))
      .targetLanguage,
    "fr",
  );
  await opt.locator("#blocked-domains").fill("bad domain");
  await opt.locator("#blocked-domains").blur();
  assert.match(await opt.locator("#save-status").textContent(), /Ungültige Domain/);
  await opt.locator("#blocked-domains").fill("");
  await opt.locator("#blocked-domains").blur();
  // Same-list edit conflict should not silently overwrite the other surface.
  await opt.locator("#blocked-domains").focus();
  await opt.locator("#blocked-domains").fill("foo.example");
  await popup.evaluate(() =>
    chrome.runtime.sendMessage({ type: "PATCH_SETTINGS", patch: { blockedDomains: ["bar.example"] } }),
  );
  await opt.locator("#blocked-domains").blur();
  await opt.waitForFunction(() => document.querySelector("#save-status").textContent.includes("anderswo geändert"));
  assert.deepEqual(
    (await opt.evaluate(async () => (await chrome.storage.sync.get("lingolensSettings")).lingolensSettings))
      .blockedDomains,
    ["bar.example"],
  );
  await opt.evaluate(() => chrome.runtime.sendMessage({ type: "PATCH_SETTINGS", patch: { blockedDomains: [] } }));
  await opt.evaluate(async () => {
    await chrome.storage.local.set({ deeplApiKey: "FAKE-TEST-KEY", deeplPlan: "free" });
    await chrome.runtime.sendMessage({
      type: "PATCH_SETTINGS",
      patch: { targetMode: "fixed", targetLanguage: "de", cloudFallback: true },
    });
  });
  // Replace only network and optional permission checks in the isolated test worker.
  await worker.evaluate(() => {
    globalThis.__cloudCalls = 0;
    chrome.permissions.contains = async () => true;
    globalThis.fetch = async () => {
      globalThis.__cloudCalls++;
      return { ok: true, json: async () => ({ translations: [{ text: "MOCK CLOUD RESULT" }] }) };
    };
  });
  const page = await context.newPage(),
    cdp = await context.newCDPSession(page),
    worlds = [];
  cdp.on("Runtime.executionContextCreated", (x) => worlds.push(x.context));
  await cdp.send("Runtime.enable");
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForSelector("#lingolens-overlay");
  const world = worlds.find((x) => x.origin === `chrome-extension://${id}`);
  assert.ok(world);
  await requireChromeAi(cdp, world.id);
  await cdp.send("Runtime.evaluate", {
    contextId: world.id,
    expression: `Translator.availability=async()=> 'available';Translator.create=async()=>{throw Error('mock unavailable')};LanguageDetector.availability=async()=> 'available';LanguageDetector.create=async()=>({detect:async()=>[{detectedLanguage:'en',confidence:.99}]})`,
  });
  await opt.evaluate(() =>
    chrome.runtime.sendMessage({ type: "PATCH_SETTINGS", patch: { confidenceThreshold: 0.66 } }),
  );
  await page.waitForTimeout(200);
  async function select(selector) {
    await page.evaluate((s) => {
      const r = document.createRange();
      r.selectNodeContents(document.querySelector(s));
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
      document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    }, selector);
  }
  await select("#editable");
  await page.waitForTimeout(250);
  assert.equal(await page.locator("#lingolens-overlay >> #selection-card").isHidden(), true);
  await select("#sample");
  const card = page.locator("#lingolens-overlay >> #selection-card"),
    action = page.locator("#lingolens-overlay >> #selection-action");
  await card.waitFor({ state: "visible" });
  await page.waitForFunction(
    () => !document.querySelector("#lingolens-overlay").shadowRoot.querySelector("#selection-action").disabled,
  );
  if (process.env.SAVE_GUI_SCREENSHOTS === "1") await page.screenshot({ path: "docs/auswahl-popover.png" });
  // A hostile page can still open the confirmation page, but cannot approve its trusted click.
  await page.evaluate(() =>
    document.querySelector("#lingolens-overlay").shadowRoot.querySelector("#selection-action").click(),
  );
  await page.waitForFunction(() =>
    document
      .querySelector("#lingolens-overlay")
      .shadowRoot.querySelector("#selection-action")
      .textContent.includes("Bestätigung"),
  );
  await page.evaluate(() =>
    document.querySelector("#lingolens-overlay").shadowRoot.querySelector("#selection-action").click(),
  );
  await page.waitForTimeout(150);
  assert.equal(context.pages().filter((p) => p.url().includes("confirm.html")).length, 0);
  const confirmationPromise = context.waitForEvent("page");
  await action.click();
  const confirmation = await confirmationPromise;
  await confirmation.waitForURL(/confirm\.html/);
  await confirmation.locator("#confirm").waitFor({ state: "visible" });
  await confirmation.waitForFunction(() => !document.querySelector("#confirm").disabled);
  assert.match(await confirmation.locator("#text").textContent(), /The people/);
  if (process.env.SAVE_GUI_SCREENSHOTS === "1") {
    await confirmation.screenshot({ path: "docs/deepl-bestaetigung.png", fullPage: true });
    await confirmation.emulateMedia({ colorScheme: "dark" });
    await confirmation.screenshot({ path: "docs/deepl-bestaetigung-dunkel.png", fullPage: true });
    await confirmation.emulateMedia({ colorScheme: "light" });
  }
  await confirmation.evaluate(() => document.querySelector("#confirm").click());
  await confirmation.waitForTimeout(200);
  assert.equal(await worker.evaluate(() => globalThis.__cloudCalls), 0, "synthetic click must not send");
  await confirmation.locator("#confirm").click();
  await page.waitForFunction(
    () =>
      document.querySelector("#lingolens-overlay").shadowRoot.querySelector("#selection-result").textContent ===
      "MOCK CLOUD RESULT",
  );
  assert.equal(await worker.evaluate(() => globalThis.__cloudCalls), 1);
  // Replacing and then deleting the output must restore the original.
  await opt.evaluate(() =>
    chrome.runtime.sendMessage({ type: "PATCH_SETTINGS", patch: { translationMode: "replace", cloudFallback: false } }),
  );
  await page.waitForTimeout(200);
  await cdp.send("Runtime.evaluate", {
    contextId: world.id,
    expression: `Translator.create=async()=>({translate:async()=> 'MOCK RESULT'})`,
  });
  const paragraph = page.locator("#sample");
  await paragraph.hover();
  await page.waitForFunction(() => {
    let e = document.querySelector("#lingolens-overlay").shadowRoot.querySelector("#translate-badge");
    return !e.hidden && e.dataset.visible === "true";
  });
  await page.locator("#lingolens-overlay >> #translate-badge").click();
  await page.waitForSelector("[data-lingolens-output]");
  assert.equal(await paragraph.evaluate((e) => getComputedStyle(e).display), "none");
  await page.locator("[data-lingolens-output]").evaluate((e) => e.remove());
  await page.waitForFunction(() => document.querySelector("#sample").style.display === "block");
  assert.equal(await paragraph.evaluate((e) => e.style.getPropertyPriority("display")), "important");
  // Long result stays in a scrollable viewport-bounded card.
  await opt.evaluate(() =>
    chrome.runtime.sendMessage({ type: "PATCH_SETTINGS", patch: { translationMode: "inline" } }),
  );
  await page.setViewportSize({ width: 320, height: 480 });
  await page.waitForTimeout(200);
  await cdp.send("Runtime.evaluate", {
    contextId: world.id,
    expression: `Translator.create=async()=>({translate:async()=> 'Long test translation '.repeat(170)})`,
  });
  // A different source forces a fresh translator rather than reusing the previous instance.
  await select("#sample");
  await card.waitFor({ state: "visible" });
  await page.locator("#lingolens-overlay >> #selection-source").selectOption("fr");
  await action.click();
  await page.waitForFunction(
    () => !document.querySelector("#lingolens-overlay").shadowRoot.querySelector("#selection-result").hidden,
  );
  const geometry = await page.evaluate(() => {
    const c = document.querySelector("#lingolens-overlay").shadowRoot.querySelector("#selection-card");
    return {
      bottom: c.getBoundingClientRect().bottom,
      overflow: getComputedStyle(c).overflowY,
      scroll: c.scrollHeight > c.clientHeight,
    };
  });
  assert.ok(geometry.bottom <= 480);
  assert.equal(geometry.overflow, "auto");
  assert.equal(geometry.scroll, true);
  // Hung detector: UI falls back after its eight-second deadline rather than waiting forever.
  const slow = await context.newPage(),
    cdp2 = await context.newCDPSession(slow),
    worlds2 = [];
  cdp2.on("Runtime.executionContextCreated", (x) => worlds2.push(x.context));
  await cdp2.send("Runtime.enable");
  await slow.goto(`http://127.0.0.1:${server.address().port}/`);
  await slow.waitForSelector("#lingolens-overlay");
  const w2 = worlds2.find((x) => x.origin === `chrome-extension://${id}`);
  await cdp2.send("Runtime.evaluate", {
    contextId: w2.id,
    expression: `LanguageDetector.availability=async()=> 'available';LanguageDetector.create=async()=>({detect:()=>new Promise(()=>{})})`,
  });
  await slow.evaluate(() => {
    let r = document.createRange();
    r.selectNodeContents(document.querySelector("#sample"));
    let s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
    document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  });
  await slow.waitForFunction(
    () => {
      let s = document.querySelector("#lingolens-overlay").shadowRoot.querySelector("#selection-status").textContent;
      return !s.includes("läuft");
    },
    null,
    { timeout: 11000 },
  );
  assert.match(await slow.locator("#lingolens-overlay >> #selection-status").textContent(), /vermutlich|nicht sicher/);
  // Native user action in extension confirmation was browser-automated; transport remained mocked.
  console.log(
    "Audit regression: settings conflicts, invalid domains, editable exclusion, protected mocked cloud confirmation, output restoration, bounded popover and hung-detector fallback passed.",
  );
} finally {
  if (context) await context.close();
  server.close();
  await rm(profile, { recursive: true, force: true });
}
