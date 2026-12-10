import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const packageJson = JSON.parse(await readFile("package.json", "utf8"));
const manifest = JSON.parse(await readFile("extension/manifest.json", "utf8"));
const about = await readFile("extension/src/about.html", "utf8");
const options = await readFile("extension/src/options.html", "utf8");

test("version is consistent across package, manifest and extension pages", () => {
  assert.equal(manifest.version, packageJson.version);
  assert.ok(about.includes(`VERSION ${packageJson.version}`));
  assert.ok(options.includes(`LingoLens ${packageJson.version}`));
});

test("release documentation exists", async () => {
  for (const file of ["TEST_RESULTS.md", "README.md", "README.en.md", "ABOUT.md", "PRIVACY.md", "CHANGELOG.md"]) {
    assert.ok((await readFile(file, "utf8")).length > 0, file);
  }
});
