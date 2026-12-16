import { mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const DIST = resolve("extension/dist");
const ASSETS = join(DIST, "assets");
const manifestPath = join(DIST, "manifest.json");
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));

async function move(from, to) {
  await mkdir(resolve(to, ".."), { recursive: true });
  await rename(from, to);
}

function rewriteMovedImports(code) {
  return code.replace(/(\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)(["'])\.\//g, "$1$2../assets/");
}

const pages = [
  { source: "popup.html", dir: "popup", name: "popup" },
  { source: "options.html", dir: "options", name: "options" },
  { source: "about.html", dir: "options", name: "about" },
  { source: "welcome.html", dir: "options", name: "welcome" },
  { source: "confirm.html", dir: "options", name: "confirm" },
];

for (const page of pages) {
  const sourcePath = join(DIST, "src", page.source);
  let html = await readFile(sourcePath, "utf8");

  const scriptMatch = html.match(/<script[^>]*src="\/assets\/([^"]+\.js)"/);
  if (!scriptMatch) throw new Error(`Missing entry script in ${page.source}`);
  const scriptAsset = scriptMatch[1];
  const targetScript = `${page.dir}/${page.name}.js`;
  const scriptCode = rewriteMovedImports(await readFile(join(ASSETS, scriptAsset), "utf8"));
  await mkdir(join(DIST, page.dir), { recursive: true });
  await writeFile(join(DIST, targetScript), scriptCode);
  await rm(join(ASSETS, scriptAsset));
  html = html.replaceAll(`/assets/${scriptAsset}`, `./${page.name}.js`);

  const cssMatch = html.match(/<link[^>]*href="\/assets\/([^"]+\.css)"/);
  if (cssMatch) {
    const cssAsset = cssMatch[1];
    await move(join(ASSETS, cssAsset), join(DIST, page.dir, `${page.name}.css`));
    html = html.replaceAll(`/assets/${cssAsset}`, `./${page.name}.css`);
  }

  if (page.dir === "popup") {
    html = html
      .replaceAll('href="about.html"', 'href="../options/about.html"')
      .replaceAll('href="options.html"', 'href="../options/options.html"');
  }

  await writeFile(join(DIST, page.dir, page.source), html);
  await rm(sourcePath);
}
await rm(join(DIST, "src"), { recursive: true, force: true });

const assetNames = await readdir(ASSETS);
const backgroundChunk = assetNames.find((name) => /^background\.ts-.*\.js$/.test(name));
if (!backgroundChunk) throw new Error("Missing background chunk");
const backgroundCode = rewriteMovedImports(await readFile(join(ASSETS, backgroundChunk), "utf8"))
  .replaceAll('"src/welcome.html"', '"options/welcome.html"')
  .replaceAll('"src/confirm.html#', '"options/confirm.html#')
  .replaceAll('"src/confirm.html"', '"options/confirm.html"');
await mkdir(join(DIST, "background"), { recursive: true });
await writeFile(join(DIST, "background", "background.js"), backgroundCode);
await writeFile(join(DIST, "background", "service-worker.js"), "import './background.js';\n");
await rm(join(ASSETS, backgroundChunk));
await rm(join(DIST, "service-worker-loader.js"), { force: true });

const contentChunk = assetNames.find((name) => /^src-content\.ts-.*\.js$/.test(name));
const contentLoader = assetNames.find((name) => /^content\.ts-loader-.*\.js$/.test(name));
if (!contentChunk || !contentLoader) throw new Error("Missing content loader or chunk");
const contentCode = rewriteMovedImports(await readFile(join(ASSETS, contentChunk), "utf8"));
await mkdir(join(DIST, "content"), { recursive: true });
await writeFile(join(DIST, "content", "app.js"), contentCode);
let loaderCode = await readFile(join(ASSETS, contentLoader), "utf8");
loaderCode = loaderCode.replaceAll(`assets/${contentChunk}`, "content/app.js");
await writeFile(join(DIST, "content", "content.js"), loaderCode);
await rm(join(ASSETS, contentChunk));
await rm(join(ASSETS, contentLoader));

manifest.background = { ...manifest.background, service_worker: "background/service-worker.js" };
manifest.action = { ...manifest.action, default_popup: "popup/popup.html" };
manifest.options_page = "options/options.html";
for (const script of manifest.content_scripts ?? []) {
  script.js = ["content/content.js"];
}
for (const resource of manifest.web_accessible_resources ?? []) {
  resource.resources = (resource.resources ?? []).map((name) =>
    name === `assets/${contentChunk}` ? "content/app.js" : name,
  );
}
await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
console.log("Restructured extension/dist into manifest.json, background/, content/, popup/ and options/.");
