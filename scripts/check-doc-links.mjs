import { readdir, readFile, stat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

const ignored = new Set(["node_modules", "dist", "extension/dist", "website-ready", ".git", "public/downloads"]);

async function markdownFiles(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!ignored.has(entry.name)) files.push(...(await markdownFiles(path)));
    } else if (entry.name.endsWith(".md")) {
      files.push(path);
    }
  }
  return files;
}

function withoutCodeBlocks(markdown) {
  const lines = [];
  let fenced = false;
  for (const line of markdown.split("\n")) {
    if (/^\s*```/.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (!fenced) lines.push(line);
  }
  return lines.join("\n");
}

const broken = [];
for (const file of await markdownFiles(resolve("."))) {
  const markdown = withoutCodeBlocks(await readFile(file, "utf8"));
  for (const match of markdown.matchAll(/\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    const href = match[1];
    if (/^(?:[a-z][a-z0-9+.-]*:|\/|#)/i.test(href)) continue;
    const path = resolve(dirname(file), decodeURIComponent(href.split(/[?#]/, 1)[0]));
    try {
      await stat(path);
    } catch {
      broken.push(`${file}: ${href}`);
    }
  }
}

if (broken.length) {
  console.error(`Broken local documentation links (${broken.length}):`);
  for (const entry of broken) console.error(`- ${entry}`);
  process.exit(1);
}
console.log("Documentation links: all local targets exist.");
