import { readdir, readFile, mkdir, writeFile, copyFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { zipSync } from 'fflate';
const root = 'extension/dist';
const files = {};
async function visit(dir) {
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, item.name);
    if (item.isDirectory()) await visit(path);
    else files[relative(root, path).replaceAll('\\', '/')] = new Uint8Array(await readFile(path));
  }
}
await visit(root);
if (!files['manifest.json']) throw new Error('Build the extension first; manifest.json is missing.');
files['README.md'] = new Uint8Array(await readFile('extension/README.md')); 
await mkdir('public/downloads', { recursive: true });
const path = 'public/downloads/LingoLens-Chrome-Extension.zip';
await writeFile(path, zipSync(files, { level: 9 }));
await copyFile(path, 'LingoLens-Chrome-Extension.zip');
console.log(`Extension ZIP created: ${path}`);
