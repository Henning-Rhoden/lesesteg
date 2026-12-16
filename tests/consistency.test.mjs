import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { strFromU8, unzipSync } from "fflate";

const packageJson = JSON.parse(await readFile("package.json", "utf8"));
const manifest = JSON.parse(await readFile("extension/manifest.json", "utf8"));
const about = await readFile("extension/src/about.html", "utf8");
const options = await readFile("extension/src/options.html", "utf8");

test("version is consistent across package, manifest and extension pages", () => {
  assert.equal(manifest.version, packageJson.version);
  assert.ok(about.includes(`VERSION ${packageJson.version}`));
  assert.ok(options.includes(`Lesesteg ${packageJson.version}`));
});

test("release documentation exists", async () => {
  for (const file of ["TEST_RESULTS.md", "README.md", "README.en.md", "ABOUT.md", "PRIVACY.md", "CHANGELOG.md"]) {
    assert.ok((await readFile(file, "utf8")).length > 0, file);
  }
});

test("Chrome and Edge packages are identical and match the current version", async () => {
  const chromeZip = await readFile("chrome/Lesesteg-Chrome-Extension.zip");
  const edgeZip = await readFile("edge/Lesesteg-Edge-Extension.zip");
  assert.deepEqual(edgeZip, chromeZip);
  const files = unzipSync(new Uint8Array(chromeZip));
  const builtManifest = JSON.parse(strFromU8(files["manifest.json"]));
  assert.equal(builtManifest.version, packageJson.version);
  assert.ok(files["README.md"]);
});
