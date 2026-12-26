import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";

async function loadModule(entry) {
  const source = (await build({ entryPoints: [entry], bundle: true, write: false, format: "cjs", platform: "node" }))
    .outputFiles[0].text;
  const mod = { exports: {} };
  Function("module", "exports", source)(mod, mod.exports);
  return mod.exports;
}

const { isValidDeeplKey } = await loadModule("extension/src/shared/deepl.ts");
const { messageType } = await loadModule("extension/src/shared/protocol.ts");

test("DeepL key validation rejects empty, spaced and implausible keys", () => {
  assert.equal(isValidDeeplKey("12345678-1234-1234-1234-123456789abc:fx"), true);
  assert.equal(isValidDeeplKey("  abcdefghijklmnop  "), true);
  assert.equal(isValidDeeplKey(""), false);
  assert.equal(isValidDeeplKey("too-short"), false);
  assert.equal(isValidDeeplKey("key with spaces inside value"), false);
  assert.equal(isValidDeeplKey("line\nbreak-key-1234567890"), false);
  assert.equal(isValidDeeplKey("x".repeat(201)), false);
});

test("messageType reads only string types from unknown messages", () => {
  assert.equal(messageType({ type: "GET_SETTINGS" }), "GET_SETTINGS");
  assert.equal(messageType({ type: 42 }), undefined);
  assert.equal(messageType(null), undefined);
  assert.equal(messageType("GET_SETTINGS"), undefined);
});
