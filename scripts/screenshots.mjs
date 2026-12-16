// Capture actual built Chrome-extension UI, including the native action popup.
// CHROME_PATH=/path/to/chrome npm run screenshots
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { mkdtemp, rm, mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
const executablePath = process.env.CHROME_PATH;
if (!executablePath) throw new Error("Set CHROME_PATH to Chrome/Chromium. Build the extension first.");
const ext = resolve(process.env.EXTENSION_PATH || "extension/dist");
const output = resolve("docs");
await mkdir(output, { recursive: true });
const server = createServer((_req, res) => {
  res.setHeader("Content-Type", "text/html");
  res.end(
    '<!doctype html><html lang="en"><body><p>People and their friends are reading together in the garden today, and the world feels a little closer.</p></body></html>',
  );
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const profile = await mkdtemp(join(tmpdir(), "lesesteg-screens-"));
let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    executablePath,
    headless: true,
    colorScheme: "light",
    locale: "de-DE",
    viewport: { width: 1180, height: 900 },
    args: ["--no-sandbox", `--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  const worker = context.serviceWorkers()[0] || (await context.waitForEvent("serviceworker"));
  const id = new URL(worker.url()).host;
  await worker.evaluate(async () => {
    const key = "lesestegSettings";
    const stored = (await chrome.storage.sync.get(key))[key] ?? {};
    await chrome.storage.sync.set({ [key]: { ...stored, interfaceLanguage: "de" } });
  });
  const site = await context.newPage();
  await site.goto(`http://127.0.0.1:${server.address().port}/`);
  await site.waitForSelector("#lesesteg-overlay");
  const cdp = await context.newCDPSession(site);
  await worker.evaluate(() => chrome.action.openPopup());
  let target;
  for (let attempt = 0; attempt < 30; attempt++) {
    const targets = await cdp.send("Target.getTargets");
    target = targets.targetInfos.find((item) => item.url === `chrome-extension://${id}/popup/popup.html`);
    if (target) break;
    await site.waitForTimeout(100);
  }
  assert.ok(target, "Native extension popup did not appear");
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId: target.targetId, flatten: false });
  let seq = 0;
  const callbacks = new Map();
  cdp.on("Target.receivedMessageFromTarget", (e) => {
    const msg = JSON.parse(e.message),
      waiter = callbacks.get(msg.id);
    if (waiter) {
      callbacks.delete(msg.id);
      if (msg.error) waiter.reject(new Error(msg.error.message));
      else waiter.resolve(msg.result);
    }
  });
  function rpc(method, params = {}) {
    return new Promise((resolve, reject) => {
      const request = ++seq;
      callbacks.set(request, { resolve, reject });
      cdp
        .send("Target.sendMessageToTarget", { sessionId, message: JSON.stringify({ id: request, method, params }) })
        .catch(reject);
    });
  }
  await site.waitForTimeout(300);
  const dimensions = await rpc("Runtime.evaluate", {
    expression:
      'JSON.stringify({width:document.body.getBoundingClientRect().width, viewport:innerWidth, native:document.documentElement.classList.contains("native-popup")})',
    returnByValue: true,
  });
  const size = JSON.parse(dimensions.result.value);
  assert.ok(
    size.native && size.width >= 380 && size.viewport >= 380,
    `native popup too narrow ${JSON.stringify(size)}`,
  );
  const host = await rpc("Runtime.evaluate", {
    expression: "document.querySelector('#current-host').innerText",
    returnByValue: true,
  });
  assert.equal(host.result.value, "127.0.0.1");
  for (const [scheme, name] of [
    ["light", "popup-hell.png"],
    ["dark", "popup-dunkel.png"],
  ]) {
    await rpc("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }] });
    await site.waitForTimeout(350);
    const image = await rpc("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
    await writeFile(join(output, name), Buffer.from(image.data, "base64"));
  }
  await rpc("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });
  await rpc("Runtime.evaluate", { expression: `document.querySelector('#domain-manager').open=true` });
  await site.waitForTimeout(350);
  const expanded = await rpc("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  await writeFile(join(output, "popup-domainlisten.png"), Buffer.from(expanded.data, "base64"));
  await rpc("Runtime.evaluate", { expression: "window.close()" }).catch(() => {});
  const options = await context.newPage();
  await options.setViewportSize({ width: 1180, height: 900 });
  await options.goto(`chrome-extension://${id}/options/options.html`);
  await options.locator("#target-mode").waitFor();
  await options.screenshot({ path: join(output, "einstellungen.png"), fullPage: true });
  await options.emulateMedia({ colorScheme: "dark" });
  await options.screenshot({ path: join(output, "einstellungen-dunkel.png"), fullPage: true });
  await options.emulateMedia({ colorScheme: "light" });
  await options.setViewportSize({ width: 390, height: 850 });
  await options.screenshot({ path: join(output, "einstellungen-schmal.png"), fullPage: true });
  const about = await context.newPage();
  await about.setViewportSize({ width: 1180, height: 900 });
  await about.goto(`chrome-extension://${id}/options/about.html`);
  await about.getByText("Henning Rhoden", { exact: false }).first().waitFor();
  assert.ok((await about.locator('a[href="../License.md"]').count()) === 1);
  await about.screenshot({ path: join(output, "about.png"), fullPage: true });
  await about.emulateMedia({ colorScheme: "dark" });
  await about.screenshot({ path: join(output, "about-dunkel.png"), fullPage: true });
  await about.emulateMedia({ colorScheme: "light" });
  await options.setViewportSize({ width: 1180, height: 900 });
  await options.locator("#interface-language").selectOption("en");
  await options.waitForFunction(() => document.querySelector(".options-intro h1")?.textContent === "The way you read.");
  await options.screenshot({ path: join(output, "einstellungen-en.png"), fullPage: true });
  await about.reload();
  await about.getByText("Henning Rhoden", { exact: false }).first().waitFor();
  await about.screenshot({ path: join(output, "about-en.png"), fullPage: true });
  const popupEn = await context.newPage();
  await popupEn.setViewportSize({ width: 410, height: 650 });
  await popupEn.goto(`chrome-extension://${id}/popup/popup.html`);
  await popupEn.locator("#enabled-toggle").waitFor({ state: "attached" });
  await popupEn.screenshot({ path: join(output, "popup-hell-en.png"), fullPage: true });
  await popupEn.locator("#domain-manager summary").click();
  await popupEn.screenshot({ path: join(output, "popup-domainlisten-en.png"), fullPage: true });
  await popupEn.close();
  await options.locator("#interface-language").selectOption("auto");
  for (const page of [options, about])
    for (const width of [320, 390, 1180]) {
      await page.setViewportSize({ width, height: 850 });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
        `overflow ${page.url()} @${width}`,
      );
    }
  console.log(
    "Screenshots saved to docs/: native popup (light/dark), options, about (light/dark), plus English popup/options/about; responsive widths tested.",
  );
} finally {
  if (context) await context.close();
  server.close();
  await rm(profile, { recursive: true, force: true });
}
