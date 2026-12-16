// Real Chromium DOM / extension tests, with mocked local AI APIs (not real translations).
// CHROME_PATH=/path/to/chrome npm run test:browser:regression
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
import { requireChromeAi } from "./lib/chrome-ai.mjs";
const exe = process.env.CHROME_PATH;
if (!exe) throw new Error("Set CHROME_PATH to a recent Chrome/Chromium executable.");
function contrastRatio(first, second) {
  const channels = (value) => {
    const hex = /^#([0-9a-f]{6})$/i.exec(value);
    if (hex) {
      const number = Number.parseInt(hex[1], 16);
      return [(number >> 16) & 255, (number >> 8) & 255, number & 255];
    }
    return (value.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
  };
  const luminance = (value) => {
    const [red, green, blue] = channels(value).map((channel) => {
      const normalized = channel / 255;
      return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const firstLuminance = luminance(first);
  const secondLuminance = luminance(second);
  return (Math.max(firstLuminance, secondLuminance) + 0.05) / (Math.min(firstLuminance, secondLuminance) + 0.05);
}
const html = `<!doctype html><meta charset="utf-8"><style>body{font:20px Arial;margin:20px}p{width:700px;margin:35px;padding:20px;background:#eee}span{display:inline-block;background:#def}</style>
<p id="sample" style="display:block!important">The people and their friends are with us <span id="nested">and they know this is the best way to enjoy the world</span> together with everyone.</p>`;
const server = createServer((_req, res) => {
  res.setHeader("Content-Type", "text/html");
  res.end(html);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const profile = await mkdtemp(join(tmpdir(), "ll-regression-"));
let context;
try {
  const ext = resolve(process.env.EXTENSION_PATH || "extension/dist");
  context = await chromium.launchPersistentContext(profile, {
    executablePath: exe,
    headless: true,
    args: ["--no-sandbox", `--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  const worker = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker"));
  const id = new URL(worker.url()).host;
  const options = await context.newPage();
  await options.goto(`chrome-extension://${id}/options/options.html`);
  await options.locator("#target-mode").selectOption("de");
  await options.evaluate(() =>
    chrome.runtime.sendMessage({ type: "PATCH_SETTINGS", patch: { interfaceLanguage: "de" } }),
  );
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const contexts = [];
  cdp.on("Runtime.executionContextCreated", (e) => contexts.push(e.context));
  await cdp.send("Runtime.enable");
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForSelector("#lesesteg-overlay");
  const world = contexts.find((x) => x.origin === `chrome-extension://${id}`);
  assert.ok(world);
  await requireChromeAi(cdp, world.id);
  // Override static methods on the already-captured native API classes in the extension isolated world.
  const result = await cdp.send("Runtime.evaluate", {
    contextId: world.id,
    returnByValue: true,
    expression: `(() => {
    let count=0; window.__translationCount=()=>count;
    Translator.availability=async()=> 'available'; Translator.create=async()=>({translate:async(t)=>{count++;return 'MOCK: '+t}});
    LanguageDetector.availability=async()=> 'available'; LanguageDetector.create=async()=>({detect:async()=>[{detectedLanguage:'fr',confidence:.99}]});
    return true;
  })()`,
  });
  assert.equal(result.result.value, true);
  await options.evaluate(() =>
    chrome.runtime.sendMessage({ type: "PATCH_SETTINGS", patch: { confidenceThreshold: 0.65 } }),
  );
  await page.waitForTimeout(200);
  const paragraph = page.locator("#sample"),
    span = page.locator("#nested"),
    badge = page.locator("#lesesteg-overlay >> #translate-badge");
  const waitBadge = () =>
    page.waitForFunction(
      () => {
        const e = document.querySelector("#lesesteg-overlay")?.shadowRoot?.querySelector("#translate-badge");
        return e && !e.hidden && e.dataset.visible === "true";
      },
      null,
      { timeout: 3000 },
    );
  const a = await paragraph.boundingBox(),
    b = await span.boundingBox();
  await page.mouse.move(a.x + 5, a.y + 5);
  await page.waitForTimeout(80);
  await page.mouse.move(b.x + 5, b.y + 5);
  await waitBadge();
  await badge.click();
  await page.waitForSelector("[data-lesesteg-output]");
  assert.match(await page.locator("[data-lesesteg-output] >> #text").textContent(), /^MOCK:/);
  await page.locator("[data-lesesteg-output] >> #restore").click();
  await paragraph.hover();
  await waitBadge();
  await badge.click();
  await page.waitForSelector("[data-lesesteg-output]");
  assert.equal(
    (
      await cdp.send("Runtime.evaluate", {
        contextId: world.id,
        expression: "window.__translationCount()",
        returnByValue: true,
      })
    ).result.value,
    1,
  );
  await options.evaluate(() =>
    chrome.runtime.sendMessage({
      type: "PATCH_SETTINGS",
      patch: { translationMode: "replace", appearance: { frame: true } },
    }),
  );
  await page.waitForTimeout(200);
  await page.mouse.move(0, 0);
  await paragraph.hover();
  await waitBadge();
  await badge.click();
  await page.waitForSelector("[data-lesesteg-output]");
  assert.deepEqual(
    await paragraph.evaluate((e) => [e.style.getPropertyValue("display"), e.style.getPropertyPriority("display")]),
    ["none", "important"],
  );
  assert.equal(await page.locator("[data-lesesteg-output] >> #translation").getAttribute("data-frame"), "true");
  const translation = page.locator("[data-lesesteg-output] >> #translation");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForTimeout(100);
  assert.ok(contrastRatio(await translation.evaluate((e) => getComputedStyle(e).color), "#ffffff") >= 4.5);
  await page.evaluate(() => {
    document.body.style.backgroundColor = "#111111";
  });
  await options.evaluate(() =>
    chrome.runtime.sendMessage({ type: "PATCH_SETTINGS", patch: { appearance: { italic: true } } }),
  );
  await page.waitForTimeout(200);
  assert.ok(contrastRatio(await translation.evaluate((e) => getComputedStyle(e).color), "#111111") >= 4.5);
  await page.evaluate(() => {
    document.body.style.backgroundColor = "";
  });
  await page.locator("[data-lesesteg-output] >> #restore").click();
  assert.deepEqual(
    await paragraph.evaluate((e) => [e.style.getPropertyValue("display"), e.style.getPropertyPriority("display")]),
    ["block", "important"],
  );
  await options.evaluate(() =>
    chrome.runtime.sendMessage({ type: "PATCH_SETTINGS", patch: { excludedLanguages: ["en"] } }),
  );
  await page.evaluate(() => {
    const r = document.createRange();
    r.selectNodeContents(document.querySelector("#sample"));
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
    document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  });
  await page.locator("#lesesteg-overlay >> #selection-card").waitFor({ state: "visible" });
  const sourceSelectStyle = await page.locator("#lesesteg-overlay >> #selection-source").evaluate((element) => {
    const style = getComputedStyle(element);
    return [style.color, style.backgroundColor];
  });
  assert.notEqual(sourceSelectStyle[1], "rgba(0, 0, 0, 0)");
  assert.ok(contrastRatio(sourceSelectStyle[0], sourceSelectStyle[1]) >= 4.5);
  await page.locator("#lesesteg-overlay >> #selection-source").selectOption("en");
  assert.equal(await page.locator("#lesesteg-overlay >> #selection-action").isDisabled(), true);
  assert.match(await page.locator("#lesesteg-overlay >> #selection-status").textContent(), /ausgeschlossen/);
  assert.equal(await page.locator("#lesesteg-overlay >> #selection-card").getAttribute("role"), "dialog");
  await page.mouse.click(5, 5);
  await page.locator("#lesesteg-overlay >> #selection-card").waitFor({ state: "hidden" });
  const toggled = await options.evaluate(async () => {
    await chrome.runtime.sendMessage({
      type: "PATCH_SETTINGS",
      patch: { blockedDomains: ["example.com"], domainExceptions: [], siteMode: "all" },
    });
    return (await chrome.runtime.sendMessage({ type: "TOGGLE_SITE", hostname: "a.example.com" })).settings;
  });
  assert.deepEqual(toggled.blockedDomains, ["example.com"]);
  assert.deepEqual(toggled.domainExceptions, ["a.example.com"]);
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${id}/popup/popup.html`);
  await popup.locator("#domain-manager summary").click();
  await popup.locator("#popup-blocked-domains").fill("example.org");
  await popup.locator("#save-domain-rules").click();
  await popup.waitForFunction(async () =>
    (await chrome.storage.sync.get("lesestegSettings")).lesestegSettings.blockedDomains.includes("example.org"),
  );
  console.log(
    "Browser regression: nested hover, mocked inline/replace/cache/restore/frame, excluded manual language, subdomain safety and popup lists passed.",
  );
  console.log("The AI APIs were mocked; this does not prove a real Chrome model or DeepL request works.");
} finally {
  if (context) await context.close();
  server.close();
  await rm(profile, { recursive: true, force: true });
}
