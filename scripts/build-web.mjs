// Builds the web app and keeps the files of earlier builds next to the new ones for a while. A page opened
// before an update asks for them by their old names, for example the first time it exports a PDF.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KEEP_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

const datesFile = (outDir) => path.join(outDir, '.old-assets.json');

/** Reads the current build into memory, since the next one empties the folder. */
export function readAssets(outDir) {
  const dir = path.join(outDir, 'assets');
  const files = new Map();
  if (fs.existsSync(dir)) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isFile()) files.set(entry.name, fs.readFileSync(path.join(dir, entry.name)));
    }
  }
  let replacedAt = {};
  try {
    replacedAt = JSON.parse(fs.readFileSync(datesFile(outDir), 'utf8'));
  } catch {
    // First build that keeps old files
  }
  return { files, replacedAt };
}

/** Puts back the files the new build did not write, except those replaced more than KEEP_DAYS ago. */
export function restoreOldAssets(outDir, old, now = Date.now()) {
  const dir = path.join(outDir, 'assets');
  const replacedAt = {};
  for (const [name, content] of old.files) {
    if (fs.existsSync(path.join(dir, name))) continue;
    const since = old.replacedAt[name] ?? now;
    if (now - since > KEEP_DAYS * DAY_MS) continue;
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, name), content);
    replacedAt[name] = since;
  }
  if (fs.existsSync(outDir)) fs.writeFileSync(datesFile(outDir), JSON.stringify(replacedAt));
  return Object.keys(replacedAt).length;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const outDir = path.resolve(args.includes('--outDir') ? args[args.indexOf('--outDir') + 1] : 'dist');
  const old = readAssets(outDir);
  const { status } = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', ...args], { stdio: 'inherit' });
  const kept = restoreOldAssets(outDir, old);
  if (kept) console.log(`Kept ${kept} files of earlier builds for pages that are still open.`);
  process.exit(status ?? 1);
}
