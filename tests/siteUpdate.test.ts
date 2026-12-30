import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readAssets, restoreOldAssets } from '../scripts/build-web.mjs';
import { createWebAppRouter } from '../server/middleware/webApp';
import { entryScript, loadChunk, loadPage, OutdatedPageError } from '../src/utils/loadChunk';

const page = (entry: string) =>
  `<script type="application/ld+json">{}</script><script type="module" crossorigin src="./assets/${entry}"></script>`;

let dist: string;
beforeEach(() => {
  dist = fs.mkdtempSync(path.join(os.tmpdir(), 'duha-dist-'));
});
afterEach(() => {
  fs.rmSync(dist, { recursive: true, force: true });
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const build = (...names: string[]) => {
  fs.rmSync(dist, { recursive: true, force: true });
  fs.mkdirSync(path.join(dist, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(dist, 'index.html'), page(names[0]));
  for (const name of names) fs.writeFileSync(path.join(dist, 'assets', name), `// ${name}`);
};
const DAY = 24 * 60 * 60 * 1000;
const update = (now: number, ...names: string[]) => {
  const old = readAssets(dist);
  build(...names);
  restoreOldAssets(dist, old, now);
  return fs.readdirSync(path.join(dist, 'assets')).sort();
};

describe('files of earlier builds', () => {
  it('stay 30 days after they were replaced, however old they are', () => {
    build('index-1.js', 'jspdf-1.js', 'font.woff2');
    expect(update(100 * DAY, 'index-2.js', 'jspdf-2.js', 'font.woff2')).toEqual([
      'font.woff2', 'index-1.js', 'index-2.js', 'jspdf-1.js', 'jspdf-2.js',
    ]);
    expect(update(120 * DAY, 'index-3.js', 'jspdf-2.js', 'font.woff2')).toContain('jspdf-1.js');
    expect(update(131 * DAY, 'index-4.js', 'jspdf-2.js', 'font.woff2')).toEqual([
      'font.woff2', 'index-2.js', 'index-3.js', 'index-4.js', 'jspdf-2.js',
    ]);
  });

  it('never replace a file of the new build', () => {
    build('index-1.js');
    const old = readAssets(dist);
    build('index-1.js');
    fs.writeFileSync(path.join(dist, 'assets', 'index-1.js'), 'new');
    restoreOldAssets(dist, old, 0);
    expect(fs.readFileSync(path.join(dist, 'assets', 'index-1.js'), 'utf8')).toBe('new');
  });
});

describe('the server', () => {
  it('answers 404 for a missing file, never the page, and lets nothing keep it', async () => {
    build('index-1.js');
    const server = express().use(createWebAppRouter(dist)).listen(0, '127.0.0.1');
    await new Promise((done) => server.once('listening', done));
    const get = (url: string) => fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${url}`);
    try {
      const missing = await get('/assets/jspdf-0.js');
      expect([missing.status, missing.headers.get('cache-control')]).toEqual([404, 'no-store']);
      expect((await get('/assets/index-1.js')).headers.get('cache-control')).toContain('immutable');
      for (const url of ['/', '/index.html', '/any/page']) {
        const res = await get(url);
        expect([url, res.status, res.headers.get('cache-control')]).toEqual([url, 200, 'no-cache']);
        expect(await res.text()).toContain('index-1.js');
      }
    } finally {
      server.close();
    }
  });
});

describe('a page opened before an update', () => {
  const failing = () => Promise.reject(new TypeError('Failed to fetch dynamically imported module: jspdf-1.js'));
  const reload = vi.fn();
  /** The page runs index-1.js; `served` is what the site answers now. */
  const open = (served: () => Promise<Response>) => {
    const kept = new Map<string, string>();
    reload.mockClear();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('document', { querySelector: () => ({ outerHTML: page('index-1.js') }) });
    vi.stubGlobal('window', { location: { pathname: '/', reload } });
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
    });
    vi.stubGlobal('fetch', vi.fn(served));
  };
  const serves = (entry: string) => async () => new Response(page(entry));

  it('is told apart from a lost connection', async () => {
    expect(entryScript(page('index-1.js'))).toBe('index-1.js');
    expect(entryScript('<p>502</p>')).toBeNull();
    open(serves('index-2.js'));
    await expect(loadChunk(failing)).rejects.toBeInstanceOf(OutdatedPageError);
    for (const served of [serves('index-1.js'), async () => new Response('', { status: 502 }), failing]) {
      open(served);
      const err = await loadChunk(failing).catch((e) => e);
      expect(err).not.toBeInstanceOf(OutdatedPageError);
      expect(err.message).toContain('الاتصال');
    }
    expect(reload).not.toHaveBeenCalled();
  });

  it('reloads itself when another page is opened, once for each version', async () => {
    open(serves('index-2.js'));
    void loadPage(failing);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    await expect(loadPage(failing)).rejects.toBeInstanceOf(OutdatedPageError);
    expect(reload).toHaveBeenCalledTimes(1);
    vi.stubGlobal('fetch', vi.fn(serves('index-3.js')));
    void loadPage(failing);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(2));
  });

  it('does not ask the site when the file loads', async () => {
    open(serves('index-2.js'));
    expect(await loadPage(async () => 'ok')).toBe('ok');
    expect(fetch).not.toHaveBeenCalled();
  });
});

it('every import() in the app goes through loadChunk or lazyPage', () => {
  const found: string[] = [];
  for (const file of fs.readdirSync('src', { recursive: true, encoding: 'utf8' })) {
    if (!/\.tsx?$/.test(file)) continue;
    const code = fs.readFileSync(path.join('src', file), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    // Types such as import('./types').Invoice load nothing
    for (const m of code.matchAll(/\bimport\(\s*['"][^'"]+['"]\s*\)(?!\.[A-Z])/g)) {
      if (!/(loadChunk|loadPage|lazyPage)\(\(\) =>\s*$/.test(code.slice(0, m.index))) found.push(`${file}: ${m[0]}`);
    }
  }
  expect(found).toEqual([]);
});
