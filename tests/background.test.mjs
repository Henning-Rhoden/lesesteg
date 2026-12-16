import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import vm from "node:vm";
const source = (
  await build({
    entryPoints: ["extension/src/background.ts"],
    bundle: true,
    write: false,
    format: "iife",
    platform: "browser",
  })
).outputFiles[0].text;
function harness() {
  let listener,
    store = {},
    session = {},
    local = { deeplApiKey: "test-secret", deeplPlan: "free" },
    fetchCount = 0,
    results = [],
    bodies = [],
    valid = true;
  const area = (get) => ({
    get: async (key) => (key === null ? structuredClone(get()) : { [key]: structuredClone(get()[key]) }),
    set: async (v) => {
      await new Promise((r) => setTimeout(r, 1));
      Object.assign(get(), structuredClone(v));
    },
    remove: async (keys) => {
      for (const k of Array.isArray(keys) ? keys : [keys]) delete get()[k];
    },
  });
  const storage = {
    sync: area(() => store),
    session: area(() => session),
    local: { setAccessLevel: async () => {}, get: async () => local },
  };
  const chrome = {
    storage,
    runtime: {
      getURL: (s) => `chrome-extension://abc/${s}`,
      onInstalled: { addListener: () => {} },
      onStartup: { addListener: () => {} },
      onMessage: {
        addListener: (fn) => {
          listener = fn;
        },
      },
    },
    i18n: { getUILanguage: () => "de" },
    commands: { onCommand: { addListener: () => {} } },
    permissions: { contains: async () => true },
    tabs: {
      onRemoved: { addListener: () => {} },
      create: async () => ({ id: 42 }),
      sendMessage: async (_id, m) => {
        if (m.type === "DEEPL_JOB_CHECK") return { valid };
        results.push(m);
      },
    },
  };
  const context = {
    chrome,
    URL,
    AbortSignal,
    console,
    setTimeout: () => 0,
    fetch: async (url, opts) => {
      fetchCount++;
      bodies.push(JSON.parse(opts.body));
      assert.equal(url, "https://api-free.deepl.com/v2/translate");
      assert.equal(opts.headers.Authorization, "DeepL-Auth-Key test-secret");
      return { ok: true, json: async () => ({ translations: [{ text: "Hallo" }] }) };
    },
  };
  vm.runInNewContext(source, context);
  function send(message, sender = { url: "chrome-extension://abc/options/options.html", tab: { id: 2 } }) {
    return new Promise((resolve) => {
      const a = listener(message, sender, resolve);
      if (a === false) queueMicrotask(() => resolve(undefined));
    });
  }
  return {
    send,
    count: () => fetchCount,
    results,
    getStore: () => store,
    bodies: () => bodies,
    setValid: (v) => {
      valid = v;
    },
    session: () => session,
  };
}
const page = { url: "https://example.com/page", tab: { id: 7 }, frameId: 0 };
const confirm = { url: "chrome-extension://abc/options/confirm.html#request", tab: { id: 42 } };
const id = "12345678-1234-4123-8123-123456789abc";
const job = {
  type: "DEEPL_PREPARE",
  id,
  text: "example text for translation",
  sourceLanguage: "en",
  targetLanguage: "de",
};
test("serial updates preserve independent concurrent settings", async () => {
  const x = harness();
  await Promise.all([
    x.send({ type: "PATCH_SETTINGS", patch: { enabled: false } }),
    x.send({ type: "PATCH_SETTINGS", patch: { targetMode: "fixed", targetLanguage: "fr" } }),
    x.send({ type: "PATCH_SETTINGS", patch: { appearance: { italic: true } } }),
    x.send({ type: "PATCH_SETTINGS", patch: { appearance: { divider: false } } }),
  ]);
  const s = x.getStore().lesestegSettings;
  assert.equal(s.enabled, false);
  assert.equal(s.targetLanguage, "fr");
  assert.equal(s.appearance.italic, true);
  assert.equal(s.appearance.divider, false);
});
test("content pages cannot modify settings or confirm DeepL jobs", async () => {
  const x = harness();
  assert.equal(
    (await x.send({ type: "PATCH_SETTINGS", patch: { cloudFallback: true } }, page)).errorCode,
    "errorSettingsContext",
  );
  assert.equal((await x.send({ type: "DEEPL_CONFIRM", id }, page)).errorCode, "errorConfirmationContext");
  assert.equal(x.count(), 0);
});
test("DeepL requires active site, trusted confirmation tab and a one-use job", async () => {
  const x = harness();
  assert.equal((await x.send(job, page)).errorCode, "errorDeeplInactive");
  await x.send({ type: "PATCH_SETTINGS", patch: { cloudFallback: true, blockedDomains: ["example.com"] } });
  assert.equal((await x.send(job, page)).errorCode, "errorDeeplInactive");
  await x.send({ type: "PATCH_SETTINGS", patch: { blockedDomains: [] } });
  assert.equal((await x.send(job, page)).ok, true);
  assert.equal(x.count(), 0);
  assert.equal(
    (await x.send({ type: "DEEPL_CONFIRM", id }, { ...confirm, tab: { id: 43 } })).errorCode,
    "errorJobWrongTab",
  );
  assert.equal(x.count(), 0);
  assert.equal((await x.send({ type: "DEEPL_REVIEW", id }, confirm)).job.text, job.text);
  assert.equal((await x.send({ type: "DEEPL_CONFIRM", id }, confirm)).ok, true);
  assert.equal(x.count(), 1);
  assert.equal(x.results.at(-1).text, "Hallo");
  assert.equal((await x.send({ type: "DEEPL_CONFIRM", id }, confirm)).errorCode, "errorJobExpired");
  assert.equal(x.count(), 1);
});
test("confirmation cannot send after original selection becomes invalid", async () => {
  const x = harness();
  await x.send({ type: "PATCH_SETTINGS", patch: { cloudFallback: true } });
  await x.send(job, page);
  x.setValid(false);
  assert.equal((await x.send({ type: "DEEPL_CONFIRM", id }, confirm)).errorCode, "errorSelectionInvalid");
  assert.equal(x.count(), 0);
  assert.equal(x.results.at(-1).errorCode, "errorSelectionInvalid");
});
test("cancel consumes the job without network access", async () => {
  const x = harness();
  await x.send({ type: "PATCH_SETTINGS", patch: { cloudFallback: true } });
  await x.send(job, page);
  assert.equal((await x.send({ type: "DEEPL_CANCEL", id }, confirm)).ok, true);
  assert.equal(x.count(), 0);
  assert.equal(x.results.at(-1).errorCode, "deeplCancelled");
});
test("site toggles preserve parent block and do not free siblings", async () => {
  const x = harness();
  await x.send({ type: "PATCH_SETTINGS", patch: { blockedDomains: ["example.com"] } });
  let r = await x.send({ type: "TOGGLE_SITE", hostname: "a.example.com" });
  assert.deepEqual(Array.from(r.settings.blockedDomains), ["example.com"]);
  assert.deepEqual(Array.from(r.settings.domainExceptions), ["a.example.com"]);
  r = await x.send({ type: "TOGGLE_SITE", hostname: "a.example.com" });
  assert.ok(r.settings.blockedDomains.includes("a.example.com"));
  assert.equal(r.settings.domainExceptions.includes("a.example.com"), false);
});
test("stale list edits are rejected instead of overwriting a concurrent update", async () => {
  const x = harness();
  await x.send({ type: "PATCH_SETTINGS", patch: { blockedDomains: ["example.com"] } });
  const conflict = await x.send({
    type: "PATCH_SETTINGS",
    patch: { blockedDomains: ["other.com"] },
    expected: { blockedDomains: [] },
  });
  assert.equal(conflict.errorCode, "errorSettingsChanged");
  assert.deepEqual(Array.from(x.getStore().lesestegSettings.blockedDomains), ["example.com"]);
});
test("DeepL maps traditional Chinese target and Chinese source to supported codes", async () => {
  const x = harness();
  await x.send({ type: "PATCH_SETTINGS", patch: { cloudFallback: true } });
  const chineseJob = {
    ...job,
    id: "22345678-1234-4123-8123-123456789abc",
    sourceLanguage: "zh-CN",
    targetLanguage: "zh-TW",
  };
  assert.equal((await x.send(chineseJob, page)).ok, true);
  assert.equal((await x.send({ type: "DEEPL_CONFIRM", id: chineseJob.id }, confirm)).ok, true);
  assert.deepEqual(x.bodies().at(-1), {
    text: [chineseJob.text],
    source_lang: "ZH",
    target_lang: "ZH-HANT",
  });
});
test("excluding zh also blocks a prepared traditional Chinese job", async () => {
  const x = harness();
  await x.send({ type: "PATCH_SETTINGS", patch: { cloudFallback: true } });
  const chineseJob = {
    ...job,
    id: "32345678-1234-4123-8123-123456789abc",
    sourceLanguage: "zh-TW",
    targetLanguage: "en",
  };
  await x.send({ type: "PATCH_SETTINGS", patch: { excludedLanguages: ["zh"] } });
  assert.equal((await x.send(chineseJob, page)).errorCode, "errorDeeplInactive");
});
