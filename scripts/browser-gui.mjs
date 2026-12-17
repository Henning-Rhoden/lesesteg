// GUI regressions. Uses a temporary profile, local page and no real AI/cloud calls.
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
const executablePath = process.env.CHROME_PATH;
if (!executablePath) throw Error("Set CHROME_PATH");
const ext = resolve(process.env.EXTENSION_PATH || "extension/dist");
const server = createServer((_, res) => {
  res.setHeader("Content-Type", "text/html");
  res.end(
    '<!doctype html><html lang="en"><body><button id="prior">Focus before translation</button><p id="sample">The people and their friends are enjoying the beautiful garden together on this lovely day.</p></body></html>',
  );
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const profile = await mkdtemp(join(tmpdir(), "lesesteg-gui-"));
let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    executablePath,
    headless: true,
    locale: "de-DE",
    viewport: { width: 1180, height: 900 },
    args: ["--no-sandbox", `--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  const worker = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker")),
    id = new URL(worker.url()).host,
    base = `chrome-extension://${id}`;
  const popup = await context.newPage();
  await popup.goto(`${base}/popup/popup.html`);
  await popup.locator("#enabled-toggle").waitFor({ state: "attached" });
  await popup.evaluate(() =>
    chrome.runtime.sendMessage({ type: "PATCH_SETTINGS", patch: { targetMode: "fixed", targetLanguage: "da" } }),
  );
  await popup.reload();
  await popup.locator("#enabled-toggle").waitFor({ state: "attached" });
  assert.equal(await popup.locator("#target-mode").inputValue(), "da");
  assert.equal(await popup.locator('#target-mode option[value="da"]').count(), 1);
  await popup.evaluate(() =>
    chrome.runtime.sendMessage({ type: "PATCH_SETTINGS", patch: { targetMode: "system", targetLanguage: "de" } }),
  );
  await popup.evaluate(() =>
    chrome.runtime.sendMessage({ type: "PATCH_SETTINGS", patch: { interfaceLanguage: "de" } }),
  );
  await popup.reload();
  await popup.locator("#enabled-toggle").waitFor({ state: "attached" });
  assert.match(await popup.locator(".main-toggle-row .control-title").textContent(), /Übersetzung aktiv/);
  await popup.evaluate(() =>
    chrome.runtime.sendMessage({ type: "PATCH_SETTINGS", patch: { interfaceLanguage: "en" } }),
  );
  await popup.reload();
  await popup.locator("#enabled-toggle").waitFor({ state: "attached" });
  assert.match(await popup.locator(".main-toggle-row .control-title").textContent(), /Translation active/);
  await popup.evaluate(() =>
    chrome.runtime.sendMessage({ type: "PATCH_SETTINGS", patch: { interfaceLanguage: "auto" } }),
  );
  for (const [width, zoom] of [
    [320, 1],
    [390, 1],
    [640, 2],
  ]) {
    await popup.setViewportSize({ width, height: 850 });
    await popup.evaluate((z) => (document.body.style.zoom = z), zoom);
    assert.equal(
      await popup.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
      `popup tab overflow at ${width}, zoom ${zoom}`,
    );
  }
  await popup.evaluate(() => (document.body.style.zoom = ""));
  const long = "very-long-subdomain-name-which-must-be-fully-visible.and-another-subdomain.with-a-long-domain.example";
  await popup.locator("#current-host").evaluate((e, s) => (e.textContent = s), long);
  assert.equal(
    await popup.locator("#current-host").evaluate((e) => e.scrollWidth <= e.clientWidth),
    true,
    "hostname should wrap",
  );
  await popup.locator("#domain-manager summary").click();
  await popup.locator("#popup-blocked-domains").fill("bad domain");
  await popup.locator("#save-domain-rules").click();
  assert.equal(await popup.locator("#popup-blocked-domains").getAttribute("aria-invalid"), "true");
  assert.equal(await popup.locator("#popup-domain-error").isVisible(), true);
  await popup.locator("#popup-blocked-domains").fill("");
  await popup.locator("#save-domain-rules").click();
  assert.equal(await popup.locator("#popup-blocked-domains").getAttribute("aria-invalid"), "false");
  const options = await context.newPage();
  await options.goto(`${base}/options/options.html`);
  await options.locator("#blocked-domains").waitFor();
  await options.locator("#interface-language").selectOption("en");
  await options.waitForFunction(() => document.querySelector(".options-intro h1")?.textContent === "The way you read.");
  await options.locator("#interface-language").selectOption("de");
  await options.waitForFunction(() => document.querySelector(".options-intro h1")?.textContent === "So, wie du liest.");
  await options.locator("#blocked-domains").fill("bad domain");
  await options.locator("#blocked-domains").blur();
  assert.equal(await options.locator("#blocked-domains").getAttribute("aria-invalid"), "true");
  assert.match(await options.locator("#blocked-domains-error").textContent(), /Ungültige/);
  if (process.env.SAVE_GUI_SCREENSHOTS === "1")
    await options.screenshot({ path: "docs/einstellungen-fehler.png", fullPage: true });
  await options.locator("#blocked-domains").fill("");
  await options.locator("#blocked-domains").blur();
  await options.waitForFunction(
    () => document.querySelector("#blocked-domains").getAttribute("aria-invalid") === "false",
  );
  // Calculate contrast for representative normal-text UI, from computed foreground and first opaque ancestor background.
  async function contrast(page, selector) {
    return page
      .locator(selector)
      .first()
      .evaluate((e) => {
        const c = (s) =>
          s
            .match(/[\d.]+/g)
            .slice(0, 3)
            .map(Number);
        let node = e,
          bg;
        while (node) {
          const color = getComputedStyle(node).backgroundColor;
          if (!color.startsWith("rgba(") || Number(color.match(/[\d.]+/g)[3]) > 0.99) {
            bg = c(color);
            break;
          }
          node = node.parentElement;
        }
        if (!bg) bg = [255, 255, 255];
        let fg = c(getComputedStyle(e).color);
        function lum(rgb) {
          const v = rgb.map((n) => n / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
          return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
        }
        const [a, b] = [lum(fg), lum(bg)].sort((a, b) => a - b);
        return (b + 0.05) / (a + 0.05);
      });
  }
  const about = await context.newPage();
  await about.goto(`${base}/options/about.html`);
  for (const scheme of ["light", "dark"]) {
    for (const p of [popup, options, about]) await p.emulateMedia({ colorScheme: scheme });
    for (const [page, selector] of [
      [popup, ".control-subtitle"],
      [popup, ".privacy-note"],
      [options, ".section-heading p"],
      [options, ".textarea-field small"],
      [options, ".save-row span"],
      [options, ".threshold-row strong"],
      [about, ".feature-grid p"],
      [about, ".privacy p"],
    ]) {
      const value = await contrast(page, selector);
      assert.ok(value >= 4.5, `${scheme} ${selector} contrast ${value.toFixed(2)} below 4.5`);
      console.log(scheme, selector, value.toFixed(2));
    }
  }
  for (const p of [options, about])
    for (const width of [320, 390, 1180]) {
      await p.setViewportSize({ width, height: 850 });
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
        `${p.url()} overflow ${width}`,
      );
    }
  // Actual keyboard traversal and focus outline on a key popup control.
  await popup.setViewportSize({ width: 390, height: 850 });
  await popup.emulateMedia({ colorScheme: "light" });
  await popup.reload();
  await popup.waitForTimeout(300);
  await popup.keyboard.press("Tab");
  assert.equal(await popup.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Einstellungen öffnen");
  await popup.keyboard.press("Tab");
  assert.equal(await popup.evaluate(() => document.activeElement?.id), "enabled-toggle");
  assert.equal(await popup.locator(".switch-track").evaluate((e) => getComputedStyle(e).outlineStyle), "solid");
  // Keep the selection-card test independent of the host system language.
  await options.evaluate(() =>
    chrome.runtime.sendMessage({
      type: "PATCH_SETTINGS",
      patch: { targetMode: "fixed", targetLanguage: "de" },
    }),
  );
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForSelector("#lesesteg-overlay");
  await page.locator("#prior").focus();
  await page.evaluate(() => {
    const r = document.createRange();
    r.selectNodeContents(document.querySelector("#sample"));
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
  });
  // The exact shortcut notification is sent by the extension from a trusted extension page.
  await page.bringToFront();
  const targetTab = await options.evaluate(async () => {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id) {
        try {
          const host = await chrome.tabs.sendMessage(tab.id, { type: "GET_HOST" });
          if (host?.ready) return tab.id;
        } catch {
          /* Content script is not ready yet. */
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return undefined;
  });
  assert.ok(targetTab);
  await options.evaluate((id) => chrome.tabs.sendMessage(id, { type: "SELECTION_SHORTCUT" }), targetTab);
  await page.locator("#lesesteg-overlay >> #selection-card").waitFor({ state: "visible" });
  assert.equal(
    await page.evaluate(() => document.querySelector("#lesesteg-overlay").shadowRoot.activeElement?.id),
    "selection-source",
  );
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#lesesteg-overlay >> #selection-card").isHidden(), true);
  assert.equal(await page.evaluate(() => document.activeElement?.id), "prior");
  await page.evaluate(() => document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true })));
  await page.locator("#lesesteg-overlay >> #selection-card").waitFor({ state: "visible" });
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#lesesteg-overlay >> #selection-card").isHidden(), true);
  // Forced-colors rendering needs a visible border and focus indicator.
  await options.emulateMedia({ forcedColors: "active" });
  await options.locator("#target-mode").focus();
  assert.notEqual(await options.locator("#target-mode").evaluate((e) => getComputedStyle(e).outlineStyle), "none");
  console.log(
    "GUI regression passed: contrast samples, responsive pages, validation association, keyboard focus/Escape and forced colors.",
  );
} finally {
  if (context) await context.close();
  server.close();
  await rm(profile, { recursive: true, force: true });
}
