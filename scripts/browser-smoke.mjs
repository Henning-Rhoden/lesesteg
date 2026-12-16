// Optional real Chromium smoke test. First run npm run build.
// Set CHROME_PATH to a recent Chrome/Chromium executable.
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
const executablePath = process.env.CHROME_PATH;
if (!executablePath) throw new Error("Set CHROME_PATH to a recent Chrome/Chromium executable.");
const fixture =
  '<!doctype html><html><body><p id="fixture">The quick brown fox is walking around the beautiful garden with a very friendly dog today.</p></body></html>';
const server = createServer(async (req, res) => {
  try {
    if (req.url === "/fixture") {
      res.setHeader("Content-Type", "text/html");
      res.end(fixture);
      return;
    }
    const path = req.url === "/" ? "index.html" : decodeURIComponent(req.url.split("?")[0]).replace(/^\/+/, "");
    if (path.includes("..")) throw new Error("invalid path");
    const data = await readFile(join("dist", path));
    res.setHeader(
      "Content-Type",
      path.endsWith(".html") ? "text/html" : path.endsWith(".zip") ? "application/zip" : "application/octet-stream",
    );
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
const profile = await mkdtemp(join(tmpdir(), "lesesteg-smoke-"));
let context;
try {
  const ext = resolve(process.env.EXTENSION_PATH || "extension/dist");
  context = await chromium.launchPersistentContext(profile, {
    executablePath,
    headless: true,
    locale: "de-DE",
    args: ["--no-sandbox", `--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  let [worker] = context.serviceWorkers();
  if (!worker) worker = await context.waitForEvent("serviceworker", { timeout: 15000 });
  const id = new URL(worker.url()).host;
  assert.ok(id);
  const welcome =
    context.pages().find((page) => page.url().includes("welcome.html")) ??
    (await context.waitForEvent("page", {
      predicate: (page) => page.url().includes("welcome.html"),
      timeout: 15000,
    }));
  await welcome.locator(".welcome-steps li").first().waitFor();
  assert.equal(await welcome.locator(".welcome-steps li").count(), 3);
  assert.ok((await welcome.locator("h1").innerText()).length > 0);
  assert.equal(
    await worker.evaluate(() => chrome.permissions.contains({ origins: ["https://api-free.deepl.com/*"] })),
    false,
    "DeepL host must not be granted by default",
  );
  const options = await context.newPage();
  await options.goto(`chrome-extension://${id}/options/options.html`);
  await options.locator("#target-mode").waitFor({ state: "visible" });
  // No optional origin was ever granted: disabling must still succeed and remove the key.
  await options.evaluate(() => chrome.storage.local.set({ deeplApiKey: "not-a-real-key", deeplPlan: "free" }));
  await options.locator("#disable-deepl").click();
  await options.getByText(/DeepL deaktiviert, Schlüssel gelöscht/).waitFor();
  assert.equal(
    await options.evaluate(async () => (await chrome.storage.local.get("deeplApiKey")).deeplApiKey),
    undefined,
  );
  assert.equal(
    await options.evaluate(() => chrome.permissions.contains({ origins: ["https://api-free.deepl.com/*"] })),
    false,
  );
  await options.locator("#target-mode").selectOption("fr");
  await options.getByText("Einstellungen gespeichert.").waitFor();
  const saved = await options.evaluate(
    async () => (await chrome.storage.sync.get("lesestegSettings")).lesestegSettings,
  );
  assert.equal(saved.targetLanguage, "fr");
  await options.locator("#threshold").evaluate((el) => {
    el.value = "75";
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await options.waitForFunction(
    async () => (await chrome.storage.sync.get("lesestegSettings")).lesestegSettings.confidenceThreshold === 0.75,
  );
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${id}/popup/popup.html`);
  const [about] = await Promise.all([context.waitForEvent("page"), popup.locator("a.about-button").click()]);
  await about.waitForLoadState();
  await about.getByRole("heading", { name: /Henning Rhoden/ }).waitFor();
  await about.getByRole("heading", { name: /GNU GPLv3/ }).waitFor();
  const license = await about.evaluate(async () => (await fetch(chrome.runtime.getURL("License.md"))).text());
  assert.match(license, /GNU GENERAL PUBLIC LICENSE/);
  await about.close();
  await popup.close();
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${port}/fixture`);
  await page.waitForSelector("#lesesteg-overlay");
  const host = await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return chrome.tabs.sendMessage(tab.id, { type: "GET_HOST" });
  });
  assert.equal(host.hostname, "127.0.0.1");
  await page.evaluate(() => {
    const p = document.querySelector("#fixture");
    const range = document.createRange();
    range.selectNodeContents(p);
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  });
  await page.locator("#lesesteg-overlay >> #selection-card").waitFor({ state: "visible" });
  await page.locator("#lesesteg-overlay >> #selection-source").selectOption("en");
  assert.equal(await page.locator("#lesesteg-overlay >> #selection-action").isDisabled(), false);
  const website = await context.newPage();
  await website.goto(`http://127.0.0.1:${port}/`);
  await website.getByText("Versteh jeden Feed.").waitFor();
  const demo = website.locator(".demo-badge");
  await demo.click();
  await website
    .getByText(
      "Es stimmt wirklich: Reisen verändert die Art, wie du die Welt siehst. Jeder Ort hat etwas Neues zu erzählen.",
    )
    .waitFor();
  const languageSelect = website.locator(".language-control select");
  await languageSelect.selectOption("en");
  await website.getByText("Understand any feed.").waitFor();
  assert.equal(await website.evaluate(() => document.documentElement.lang), "en");
  await languageSelect.selectOption("de");
  await website.getByText("Versteh jeden Feed.").waitFor();
  for (const width of [320, 390, 1440]) {
    await website.setViewportSize({ width, height: 850 });
    const overflow = await website.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(overflow, false, `Website overflows at ${width}px`);
  }
  assert.equal(
    await website.locator(".hero-image").evaluate((image) => image.complete && image.naturalWidth > 0),
    true,
    "Hero image must load",
  );
  async function contrast(selector) {
    return website
      .locator(selector)
      .first()
      .evaluate((element) => {
        const rgb = (value) =>
          value
            .match(/[\d.]+/g)
            .slice(0, 3)
            .map(Number);
        let node = element;
        let background;
        while (node) {
          const color = getComputedStyle(node).backgroundColor;
          if (!color.startsWith("rgba(") || Number(color.match(/[\d.]+/g)[3]) > 0.99) {
            background = rgb(color);
            break;
          }
          node = node.parentElement;
        }
        if (!background) background = [255, 255, 255];
        const luminance = (color) =>
          color
            .map((channel) => channel / 255)
            .map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
            .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
        const [darker, lighter] = [luminance(rgb(getComputedStyle(element).color)), luminance(background)].sort(
          (a, b) => a - b,
        );
        return (lighter + 0.05) / (darker + 0.05);
      });
  }
  for (const selector of [
    ".section-intro > p:last-child",
    ".eyebrow",
    ".detail-item p",
    ".detail-index",
    ".detail-state",
    ".install-step p",
    ".install-note",
    ".site-footer > p",
    ".footer-top",
    ".translation-label",
    ".post-handle",
    ".feed-side-note > span",
    ".side-note-number",
  ]) {
    const ratio = await contrast(selector);
    assert.ok(ratio >= 4.5, `${selector} contrast ${ratio.toFixed(2)} below 4.5`);
  }
  const filePage = await context.newPage();
  await filePage.goto(`file://${resolve("dist/index.html")}`);
  await filePage.getByText("Versteh jeden Feed.").waitFor();
  assert.equal(
    await filePage.locator(".hero-image").evaluate((image) => image.complete && image.naturalWidth > 0),
    true,
    "Hero image must also load from file://",
  );
  await filePage.close();
  assert.equal((await website.request.get(`http://127.0.0.1:${port}/about.html`)).status(), 200);
  const aboutPage = await context.newPage();
  await aboutPage.goto(`http://127.0.0.1:${port}/about.html`);
  assert.equal(await aboutPage.locator(".eyebrow").textContent(), "ÜBER LESESTEG");
  await aboutPage.locator("#language-select").selectOption("en");
  assert.equal(await aboutPage.locator(".eyebrow").textContent(), "ABOUT LESESTEG");
  await aboutPage.close();
  const download = await website.request.get(`http://127.0.0.1:${port}/downloads/Lesesteg-Chrome-Extension.zip`);
  assert.equal(download.status(), 200);
  assert.equal((await download.body()).subarray(0, 2).toString(), "PK");
  console.log("Browser smoke: Extension loaded, settings/slider saved, selection opened, website and ZIP served.");
  console.log("Not tested: real Chrome AI model download/translation, DeepL credentials or real-world sites.");
} finally {
  if (context) await context.close();
  server.close();
  await rm(profile, { recursive: true, force: true });
}
