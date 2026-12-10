import { access, cp, mkdir, rename, rm } from "node:fs/promises";
import { resolve } from "node:path";

const source = resolve("dist");
const target = resolve("website-ready");
const staging = resolve("website-ready.tmp");

for (const file of ["index.html", "about.html", "about.js", "downloads/LingoLens-Chrome-Extension.zip"]) {
  await access(resolve(source, file)).catch(() => {
    throw new Error(`Website build is incomplete: dist/${file} is missing. Run npm run build.`);
  });
}

await rm(staging, { recursive: true, force: true });
await mkdir(staging, { recursive: true });
await cp(source, staging, { recursive: true });
await rm(target, { recursive: true, force: true });
await rename(staging, target);

console.log("Website snapshot synced: dist -> website-ready");
