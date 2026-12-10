import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { build } from "esbuild";

async function loadModule(entry) {
  const source = (await build({ entryPoints: [entry], bundle: true, write: false, format: "cjs", platform: "node" }))
    .outputFiles[0].text;
  const mod = { exports: {} };
  Function("module", "exports", source)(mod, mod.exports);
  return mod.exports;
}

const extensionI18n = await loadModule("extension/src/shared/i18n.ts");
const extensionMessages = await loadModule("extension/src/shared/messages.ts");
const websiteMessages = await loadModule("src/i18n/messages.ts");

function assertParity(en, de, label) {
  assert.deepEqual(Object.keys(de).sort(), Object.keys(en).sort(), `${label}: key sets differ`);
  for (const key of Object.keys(en)) {
    assert.equal(typeof en[key], "string", `${label}.en.${key}`);
    assert.equal(typeof de[key], "string", `${label}.de.${key}`);
    assert.ok(en[key].length > 0, `${label}.en.${key} empty`);
    assert.ok(de[key].length > 0, `${label}.de.${key} empty`);
    const placeholders = (value) => [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
    assert.deepEqual(placeholders(de[key]), placeholders(en[key]), `${label}.${key}: placeholders differ`);
  }
}

test("extension and website catalogs are complete and have matching placeholders", () => {
  assertParity(extensionMessages.en, extensionMessages.de, "extension");
  assertParity(websiteMessages.en, websiteMessages.de, "website");
});

test("interface language resolves manual overrides and falls back to English", () => {
  const { resolveInterfaceLanguage } = extensionI18n;
  assert.equal(resolveInterfaceLanguage("auto", "de-DE"), "de");
  assert.equal(resolveInterfaceLanguage("auto", "de"), "de");
  assert.equal(resolveInterfaceLanguage("auto", "en-US"), "en");
  assert.equal(resolveInterfaceLanguage("auto", "fr-FR"), "en");
  assert.equal(resolveInterfaceLanguage("de", "en-US"), "de");
  assert.equal(resolveInterfaceLanguage("en", "de-DE"), "en");
  assert.equal(resolveInterfaceLanguage("unknown", "de-DE"), "de");
});

test("translation interpolates values and keeps unknown placeholders", () => {
  const { t } = extensionI18n;
  assert.equal(t("de", "errorDeeplHttp", { status: 500 }), "DeepL-Anfrage fehlgeschlagen (HTTP 500).");
  assert.equal(t("en", "selectionTranslateInto", { language: "German" }), "Translate into German");
  assert.equal(t("en", "selectionTranslateInto"), "Translate into {language}");
});

test("manifest locale files cover every __MSG__ placeholder", async () => {
  const manifest = await readFile("extension/manifest.json", "utf8");
  const keys = [...manifest.matchAll(/__MSG_([A-Za-z0-9_]+)__/g)].map((match) => match[1]);
  assert.ok(keys.length > 0);
  for (const locale of ["en", "de"]) {
    const messages = JSON.parse(await readFile(`extension/public/_locales/${locale}/messages.json`, "utf8"));
    for (const key of keys) assert.ok(messages[key]?.message, `${locale}: missing ${key}`);
  }
});

test("all statically referenced UI keys exist in both extension catalogs", async () => {
  const files = await readdir("extension/src", { recursive: true });
  const used = new Set();
  for (const file of files) {
    if (file.endsWith(".html")) {
      const html = await readFile(`extension/src/${file}`, "utf8");
      for (const match of html.matchAll(/data-i18n(?:-[a-z-]+)?="([^"]+)"/g)) used.add(match[1]);
    } else if (file.endsWith(".ts")) {
      const source = await readFile(`extension/src/${file}`, "utf8");
      for (const match of source.matchAll(/\bt\([^,]+,\s*"([A-Za-z0-9]+)"/g)) used.add(match[1]);
    }
  }
  assert.ok(used.size > 0);
  for (const key of used) {
    assert.ok(extensionMessages.en[key], `en: missing ${key}`);
    assert.ok(extensionMessages.de[key], `de: missing ${key}`);
  }
});
