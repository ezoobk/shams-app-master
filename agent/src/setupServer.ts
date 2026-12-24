import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { AGENT_VERSION, linkFilePath, localNetworks, readLinkFile, type LinkFile } from './config.js';
import { setupPageHtml } from './setupPage.js';

/** The Windows side of installing, passed in so the page can be tested without touching Windows. */
export interface SetupActions {
  /** Stops a running agent, protects the settings folder and puts the program in place; returns its path. */
  prepare(): Promise<string>;
  /** Registers the agent to start with Windows and starts it. */
  activate(exePath: string): void;
  remove(): void;
}

export interface SetupServer {
  url: string;
  close: () => Promise<void>;
}

export function normalizeSiteUrl(raw: string): string {
  const url = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
  const loopback = url.hostname === '127.0.0.1' || url.hostname === 'localhost';
  if (url.protocol !== 'https:' && !loopback) throw new Error('عنوان الموقع يجب أن يبدأ بـ https.');
  return url.origin;
}

async function claim(siteUrl: string, code: string): Promise<LinkFile> {
  let res: Response;
  try {
    res = await fetch(`${siteUrl}/api/public/agent-pairing/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, hostName: os.hostname(), networks: localNetworks(), agentVersion: AGENT_VERSION }),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new Error(`تعذر الوصول إلى الموقع ${siteUrl}. تأكد من اتصال هذا الكمبيوتر بالإنترنت.`);
  }
  const body = (await res.json().catch(() => ({}))) as {
    error?: string;
    data?: { agentId: string; tenantId: string; tenantName: string; apiKey: string };
  };
  if (!res.ok || !body.data) throw new Error(body.error || `رفض الموقع الربط (${res.status}).`);
  return { cloudApiUrl: siteUrl, ...body.data };
}

async function readBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  let raw = '';
  for await (const chunk of req) {
    raw += String(chunk);
    if (raw.length > 10_000) throw new Error('الطلب كبير.');
  }
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

/**
 * The setup page opens in the PC's browser from this program itself. It answers only this machine, and only
 * with the secret in the address it was opened with, because it runs with administrator rights.
 */
export async function startSetupServer(opts: {
  dataDir: string;
  defaultSiteUrl: string;
  actions: SetupActions;
  onIdle?: () => void;
  idleMs?: number;
}): Promise<SetupServer> {
  const secret = crypto.randomBytes(24).toString('hex');
  let host = '';
  let busy = false;
  let idle: ReturnType<typeof setTimeout> | null = null;
  const touch = (): void => {
    if (idle) clearTimeout(idle);
    if (opts.onIdle) idle = setTimeout(opts.onIdle, opts.idleMs ?? 20 * 60 * 1000);
  };

  const server = http.createServer((req, res) => {
    const json = (status: number, body: unknown): void => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(body));
    };
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (req.headers.host !== host || !url.pathname.startsWith(`/${secret}/`)) {
      json(404, { error: 'not found' });
      return;
    }
    touch();
    const action = url.pathname.slice(secret.length + 2);

    void (async () => {
      if (req.method === 'GET' && action === '') {
        const link = readLinkFile(opts.dataDir);
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'",
        });
        res.end(
          setupPageHtml({
            siteUrl: link?.cloudApiUrl ?? opts.defaultSiteUrl,
            linkedTo: link?.tenantName ?? null,
            hostName: os.hostname(),
            networks: localNetworks(),
          })
        );
        return;
      }
      if (req.method !== 'POST' || busy) {
        json(busy ? 409 : 404, { error: busy ? 'العملية جارية، انتظر قليلاً.' : 'not found' });
        return;
      }
      busy = true;
      try {
        const body = await readBody(req);
        if (action === 'link') {
          const siteUrl = normalizeSiteUrl(String(body.siteUrl || opts.defaultSiteUrl));
          // The code works once, so it is spent only after everything that can fail before it is done.
          const exePath = await opts.actions.prepare();
          const link = await claim(siteUrl, String(body.code ?? ''));
          fs.mkdirSync(opts.dataDir, { recursive: true });
          fs.writeFileSync(linkFilePath(opts.dataDir), JSON.stringify(link, null, 2), 'utf8');
          opts.actions.activate(exePath);
          json(200, { tenantName: link.tenantName });
        } else if (action === 'remove') {
          opts.actions.remove();
          fs.rmSync(linkFilePath(opts.dataDir), { force: true });
          json(200, {});
        } else {
          json(404, { error: 'not found' });
        }
      } catch (err) {
        json(400, { error: err instanceof Error ? err.message : String(err) });
      } finally {
        busy = false;
      }
    })();
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  host = `127.0.0.1:${(server.address() as AddressInfo).port}`;
  touch();
  return {
    url: `http://${host}/${secret}/`,
    close: async () => {
      if (idle) clearTimeout(idle);
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

/** Punches of one company never mix with another's, even when the PC is linked to a different company later. */
export const bufferPathFor = (dataDir: string, tenantId: string): string =>
  path.join(dataDir, `punches-${tenantId.replace(/[^0-9a-f-]/gi, '')}.sqlite`);
