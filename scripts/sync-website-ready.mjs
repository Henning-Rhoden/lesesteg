import { access, cp, mkdir, rename, rm } from "node:fs/promises";
import { resolve } from "node:path";

const source = resolve("dist");
const target = resolve("website-ready");
const staging = resolve("website-ready.tmp");

await access(resolve(source, "index.html")).catch(() => {
  throw new Error("Build the website first: dist/index.html is missing.");
});

await rm(staging, { recursive: true, force: true });
await mkdir(staging, { recursive: true });
await cp(source, staging, { recursive: true });
await rm(target, { recursive: true, force: true });
await rename(staging, target);

console.log("Website snapshot synced: dist -> website-ready");
