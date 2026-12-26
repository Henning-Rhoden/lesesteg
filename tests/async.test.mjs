import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
const output = (
  await build({
    entryPoints: ["extension/src/shared/async.ts"],
    bundle: true,
    write: false,
    format: "cjs",
    platform: "node",
  })
).outputFiles[0].text;
const mod = { exports: {} };
Function("module", "exports", output)(mod, mod.exports);
const { withTimeout, TimeoutError } = mod.exports;
test("hung operations time out with TimeoutError and invoke cancellation", async () => {
  let aborted = false;
  await assert.rejects(
    withTimeout(new Promise(() => {}), 20, () => {
      aborted = true;
    }),
    (error) =>
      error instanceof TimeoutError && error.name === "TimeoutError" && /Zeitlimit erreicht/.test(error.message),
  );
  assert.equal(aborted, true);
});
test("completed operations return normally and do not cancel", async () => {
  let aborted = false;
  assert.equal(
    await withTimeout(Promise.resolve("ok"), 100, () => {
      aborted = true;
    }),
    "ok",
  );
  assert.equal(aborted, false);
});
