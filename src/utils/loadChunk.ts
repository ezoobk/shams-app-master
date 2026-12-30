import { lazy, type ComponentType } from 'react';

/** This page was opened before the site was updated, and a file it needs is gone. Only a reload helps. */
export class OutdatedPageError extends Error {
  constructor() {
    super('صدر تحديث للنظام بعد فتح هذه الصفحة. حدّث الصفحة للمتابعة.');
    this.name = 'OutdatedPageError';
  }
}

const RELOADED_FOR_KEY = 'duha_reloaded_for';

/** The main script an index.html names. Its name changes with every build that changes the app. */
export function entryScript(html: string): string | null {
  for (const [tag] of html.matchAll(/<script\b[^>]*>/gi)) {
    if (!/\btype=["']module["']/i.test(tag)) continue;
    const src = tag.match(/\bsrc=["']([^"']+)["']/i)?.[1];
    if (src) return src.split(/[?#]/)[0].split('/').pop() || null;
  }
  return null;
}

/** The main script of the site's current version when it is not the one this page runs, otherwise null. */
async function newerEntry(): Promise<string | null> {
  try {
    const running = entryScript(document.querySelector('script[type="module"][src]')?.outerHTML ?? '');
    const res = await fetch(window.location.pathname, { cache: 'no-store' });
    const current = res.ok ? entryScript(await res.text()) : null;
    return running && current && running !== current ? current : null;
  } catch {
    return null; // Offline, or the server is restarting: not known to be an update
  }
}

/** Loads a part of the app on demand. Every `import()` goes through here, so it survives an update of the site. */
export async function loadChunk<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (err) {
    console.error('Could not load a part of the app:', err);
    if (await newerEntry()) throw new OutdatedPageError();
    throw new Error('تعذر تحميل جزء من النظام. تحقق من الاتصال بالإنترنت ثم أعد المحاولة.', { cause: err });
  }
}

/** Like loadChunk for a whole page being opened: nothing on it can be lost yet, so an outdated one reloads itself. */
export async function loadPage<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await loadChunk(load);
  } catch (err) {
    if (!(err instanceof OutdatedPageError)) throw err;
    const target = await newerEntry();
    // Once per version: if the browser still gets the old page after a reload, show the error instead of looping
    if (!target || sessionStorage.getItem(RELOADED_FOR_KEY) === target) throw err;
    sessionStorage.setItem(RELOADED_FOR_KEY, target);
    window.location.reload();
    return new Promise<T>(() => {});
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const lazyPage = <P extends ComponentType<any>>(load: () => Promise<P>) =>
  lazy(() => loadPage(load).then((page) => ({ default: page })));
