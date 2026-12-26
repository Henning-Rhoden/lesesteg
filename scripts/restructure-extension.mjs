import { access, mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const DIST = resolve("extension/dist");
const ASSETS = join(DIST, "assets");
const manifestPath = join(DIST, "manifest.json");
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function move(from, to) {
  if (!(await exists(from))) throw new Error(`Expected build file is missing: ${from}`);
  await mkdir(resolve(to, ".."), { recursive: true });
  await rename(from, to);
}

function rewriteMovedImports(code) {
  return code.replace(/(\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)(["'])\.\//g, "$1$2../assets/");
}

function referencedAsset(code, label) {
  const matches = [...code.matchAll(/["'](?:\.\/)?(?:assets\/)?([^"']+\.js)["']/g)].map((match) => match[1]);
  const asset = matches.find((name) => !name.endsWith("polyfill.js")) ?? matches[0];
  if (!asset) throw new Error(`${label} does not reference a JS bundle. The @crxjs build layout changed.`);
  return asset;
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
  if (!(await exists(sourcePath))) throw new Error(`Expected page entry is missing: src/${page.source}`);
  let html = await readFile(sourcePath, "utf8");

  const scriptMatch = html.match(/<script[^>]*src="\/assets\/([^"]+\.js)"/);
  if (!scriptMatch) throw new Error(`Missing entry script in ${page.source}`);
  const scriptAsset = scriptMatch[1];
  if (!(await exists(join(ASSETS, scriptAsset))))
    throw new Error(`Entry script ${scriptAsset} for ${page.source} is missing in assets/`);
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

const workerLoaderPath = join(DIST, "service-worker-loader.js");
if (!(await exists(workerLoaderPath)))
  throw new Error("Missing service-worker-loader.js. The @crxjs build layout changed.");
const workerReference = referencedAsset(await readFile(workerLoaderPath, "utf8"), "service-worker-loader.js");
const backgroundChunk = workerReference.split("/").pop();
if (!assetNames.includes(backgroundChunk))
  throw new Error(`Background bundle ${backgroundChunk} is missing in assets/. The @crxjs build layout changed.`);
const backgroundCode = rewriteMovedImports(await readFile(join(ASSETS, backgroundChunk), "utf8"))
  .replaceAll('"src/welcome.html"', '"options/welcome.html"')
  .replaceAll('"src/confirm.html#', '"options/confirm.html#')
  .replaceAll('"src/confirm.html"', '"options/confirm.html"');
await mkdir(join(DIST, "background"), { recursive: true });
await writeFile(join(DIST, "background", "background.js"), backgroundCode);
await writeFile(join(DIST, "background", "service-worker.js"), "import './background.js';\n");
await rm(join(ASSETS, backgroundChunk));
await rm(workerLoaderPath, { force: true });

const contentLoaderFromManifest = manifest.content_scripts?.[0]?.js?.[0];
const contentLoader = contentLoaderFromManifest?.split("/").pop();
if (!contentLoader || !assetNames.includes(contentLoader))
  throw new Error("Missing content script loader from manifest. The @crxjs build layout changed.");
const contentReference = referencedAsset(await readFile(join(ASSETS, contentLoader), "utf8"), "content script loader");
const contentChunk = contentReference.split("/").pop();
if (!assetNames.includes(contentChunk))
  throw new Error(`Content bundle ${contentChunk} is missing in assets/. The @crxjs build layout changed.`);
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

// Verify that everything the manifest points at exists after restructuring.
const referencedFiles = [
  manifest.background.service_worker,
  manifest.action.default_popup,
  manifest.options_page,
  ...Object.values(manifest.icons ?? {}),
  ...Object.values(manifest.action.default_icon ?? {}),
  ...(await Promise.all((manifest.content_scripts ?? []).flatMap((script) => script.js ?? []))),
  ...(manifest.web_accessible_resources ?? []).flatMap((resource) => resource.resources ?? []),
  `_locales/${manifest.default_locale}/messages.json`,
];
for (const file of referencedFiles) {
  if (!(await exists(join(DIST, file)))) {
    throw new Error(`Manifest references a file that does not exist after restructuring: ${file}`);
  }
}
console.log("Restructured extension/dist into manifest.json, background/, content/, popup/ and options/.");
