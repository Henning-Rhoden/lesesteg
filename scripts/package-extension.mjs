import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { zipSync } from "fflate";
const root = "extension/dist";
const files = {};
async function visit(dir) {
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, item.name);
    if (item.isDirectory()) await visit(path);
    else files[relative(root, path).replaceAll("\\", "/")] = new Uint8Array(await readFile(path));
  }
}
await visit(root);
if (!files["manifest.json"]) throw new Error("Build the extension first; manifest.json is missing.");
const packageVersion = JSON.parse(await readFile("package.json", "utf8")).version;
const manifestVersion = JSON.parse(await readFile("extension/manifest.json", "utf8")).version;
const builtManifest = JSON.parse(new TextDecoder().decode(files["manifest.json"]));
if (packageVersion !== manifestVersion || packageVersion !== builtManifest.version) {
  throw new Error(
    `Version mismatch: package.json ${packageVersion}, manifest.json ${manifestVersion}, build ${builtManifest.version}`,
  );
}
if (!builtManifest.default_locale || !files[`_locales/${builtManifest.default_locale}/messages.json`]) {
  throw new Error(`Missing _locales/${builtManifest.default_locale ?? "?"}/messages.json in the extension build.`);
}
files["README.md"] = new Uint8Array(await readFile("extension/README.md"));
const sortedFiles = Object.fromEntries(
  Object.keys(files)
    .sort()
    .map((name) => [name, files[name]]),
);
const archive = zipSync(sortedFiles, { level: 9, mtime: new Date("2026-01-01T12:00:00Z") });
await mkdir("chrome", { recursive: true });
await mkdir("edge", { recursive: true });
await mkdir("public/downloads", { recursive: true });
await writeFile("chrome/Lesesteg-Chrome-Extension.zip", archive);
await writeFile("edge/Lesesteg-Edge-Extension.zip", archive);
await writeFile("public/downloads/Lesesteg-Chrome-Extension.zip", archive);
await writeFile("Lesesteg-Chrome-Extension.zip", archive);
console.log(
  "Extension ZIP created: chrome/Lesesteg-Chrome-Extension.zip, edge/Lesesteg-Edge-Extension.zip, public/downloads/Lesesteg-Chrome-Extension.zip",
);
